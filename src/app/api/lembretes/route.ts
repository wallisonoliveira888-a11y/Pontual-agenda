import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { accessOf, allowedModules, loadSubscription } from "@/lib/subscription";
import { sendReminder, sendReturn, whatsappConfigured, type SendResult } from "@/lib/whatsapp";
import { RETURN_WINDOW_DAYS, dueReminder, quietNow, returnHour } from "@/lib/reminders";
import { returnVars } from "@/lib/messages";
import { daysSince, timeLabel } from "@/lib/time";
import { siteUrl } from "@/lib/site";
import type { Business } from "@/lib/types";

// Manda os lembretes automáticos. O banco chama este endereço a cada 10 minutos
// (supabase/migrations/018_lembretes_automaticos.sql).

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TIME_BUDGET_MS = 45000;
const RETURNS_PER_RUN = 5; // por estabelecimento, para não disparar tudo de uma vez

type Admin = ReturnType<typeof createAdminClient>;
type Appt = {
  id: string; business_id: string; customer_id: string | null; starts_at: string; created_at: string; services_label: string; customer_address?: string | null;
  customers: { name: string; phone: string; no_reminders: boolean } | null;
  professionals: { name: string } | null;
};

async function authorized(request: NextRequest, admin: Admin): Promise<boolean> {
  const { data } = await admin.from("app_secrets").select("value").eq("name", "reminders_cron").maybeSingle<{ value: string }>();
  if (!data?.value) return false;
  const got = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${data.value}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Reserva o lembrete antes de mandar. Se outra rodada já reservou (ref repetida), devolve null. */
async function claim(admin: Admin, row: { business_id: string; appointment_id?: string; customer_id: string | null; kind: "appointment" | "return"; ref: string }) {
  const { data } = await admin.from("reminders").insert({ ...row, channel: "auto", status: "sending" }).select("id").maybeSingle<{ id: string }>();
  return data?.id ?? null;
}

async function finish(admin: Admin, id: string, result: SendResult) {
  // Sem saldo de mensagens: solta a reserva, para sair se o plano mudar ou o mês virar
  if (result === "no_quota") {
    await admin.from("reminders").delete().eq("id", id);
    return;
  }
  await admin.from("reminders").update({ status: result === "sent" ? "sent" : "failed" }).eq("id", id);
}

export async function POST(request: NextRequest) {
  const admin = createAdminClient();
  if (!(await authorized(request, admin))) return new Response("não autorizado", { status: 401 });
  if (!whatsappConfigured()) return Response.json({ skipped: "not_configured" });

  const started = Date.now();
  const outOfTime = () => Date.now() - started > TIME_BUDGET_MS;
  const now = new Date();
  const stats = { reminders: 0, returns: 0, failed: 0 };

  const { data: rows, error } = await admin
    .from("businesses").select("*").or("reminder_enabled.eq.true,return_enabled.eq.true").returns<Business[]>();
  if (error) {
    console.error("Lembretes: erro ao buscar estabelecimentos", error.message);
    return new Response("erro", { status: 500 });
  }
  // Só quem está com o plano em dia e com lembretes incluídos
  const businesses: Business[] = [];
  for (const b of rows ?? []) {
    const sub = await loadSubscription(admin, b.id);
    const access = accessOf(sub);
    if (access.state !== "blocked" && allowedModules(sub, access).has("reminders")) businesses.push(b);
  }
  const hourOf = (b: Business) => Number(timeLabel(now, b.timezone).slice(0, 2));

  // 1) Antes do horário (primeiro, porque tem hora para chegar)
  for (const b of businesses.filter((x) => x.reminder_enabled)) {
    if (outOfTime()) break;
    const minutes = b.reminder_minutes?.length ? b.reminder_minutes : [120];
    const { data: appts } = await admin
      .from("appointments")
      .select(`id, business_id, customer_id, starts_at, created_at, services_label, customers(name, phone, no_reminders), professionals(name)${b.home_service_mode !== undefined ? ", customer_address" : ""}`)
      .eq("business_id", b.id).eq("status", "confirmed")
      .gt("starts_at", now.toISOString())
      .lte("starts_at", new Date(now.getTime() + Math.max(...minutes) * 60000).toISOString())
      .order("starts_at").returns<Appt[]>();
    const { data: done } = appts?.length
      ? await admin.from("reminders").select("ref, appointment_id, channel").in("appointment_id", appts.map((a) => a.id))
          .returns<{ ref: string; appointment_id: string; channel: string }[]>()
      : { data: [] };
    for (const a of appts ?? []) {
      if (outOfTime()) break;
      const c = a.customers;
      if (!c || c.no_reminders || !/^\d{10,13}$/.test(c.phone)) continue;
      const due = dueReminder(a.starts_at, a.created_at, minutes, now);
      if (due === null || quietNow(hourOf(b), (new Date(a.starts_at).getTime() - now.getTime()) / 60000)) continue;
      const ref = `auto:${a.id}:${new Date(a.starts_at).getTime()}:${due}`;
      // Já saiu, ou o dono já lembrou pelo botão
      if ((done ?? []).some((r) => r.appointment_id === a.id && (r.ref === ref || r.channel === "manual"))) continue;
      const id = await claim(admin, { business_id: b.id, appointment_id: a.id, customer_id: a.customer_id, kind: "appointment", ref });
      if (!id) continue;
      const result = await sendReminder({
        business: b, appointmentId: a.id, customerName: c.name, phone: c.phone,
        startsAt: a.starts_at, services: a.services_label, professional: a.professionals?.name ?? "", customerAddress: a.customer_address,
      });
      await finish(admin, id, result);
      if (result === "sent") stats.reminders++; else stats.failed++;
    }
  }

  // 2) Faz tempo que não vem
  const site = await siteUrl();
  for (const b of businesses.filter((x) => x.return_enabled)) {
    if (outOfTime()) break;
    if (!returnHour(hourOf(b))) continue;
    const days = b.return_days ?? 20;
    const { data: due } = await admin.rpc("return_due", {
      p_business_id: b.id, p_days: days, p_max_days: days + RETURN_WINDOW_DAYS, p_limit: 100,
    });
    let sent = 0;
    for (const c of (due ?? []) as { id: string; name: string; phone: string; last_visit: string }[]) {
      if (sent >= RETURNS_PER_RUN || outOfTime()) break;
      const id = await claim(admin, { business_id: b.id, customer_id: c.id, kind: "return", ref: `auto:${c.id}:${new Date(c.last_visit).getTime()}` });
      if (!id) continue;
      const result = await sendReturn({
        businessId: b.id, phone: c.phone,
        vars: returnVars({ customerName: c.name, days: daysSince(c.last_visit, b.timezone), businessName: b.name, link: `${site}/${b.slug}`, phone: b.phone }),
      });
      await finish(admin, id, result);
      sent++;
      if (result === "sent") stats.returns++; else stats.failed++;
      if (result === "no_quota") break;
    }
  }

  return Response.json(stats);
}
