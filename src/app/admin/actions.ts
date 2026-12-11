"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { GRACE_DAYS, getPlan } from "@/lib/plans";
import type { Subscription } from "@/lib/subscription";

export type AdminState = { ok?: string; error?: string } | undefined;

const DAY = 86400000;
const fmt = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" });

async function load(businessId: string) {
  const admin = createAdminClient();
  const { data } = await admin.from("subscriptions").select("*").eq("business_id", businessId).maybeSingle<Subscription>();
  return { admin, sub: data };
}

async function save(businessId: string, patch: Partial<Subscription>) {
  const admin = createAdminClient();
  const { error } = await admin
    .from("subscriptions")
    .upsert({ business_id: businessId, ...patch, updated_at: new Date().toISOString() }, { onConflict: "business_id" });
  if (error) throw new Error(error.message);
}

/** Guarda no histórico (se a migração 008 ainda não rodou, só ignora). */
async function log(businessId: string, adminEmail: string, action: string, detail: string, note?: string) {
  const admin = createAdminClient();
  const { error } = await admin.from("admin_actions").insert({ business_id: businessId, action, detail, note: note || null, admin_email: adminEmail });
  if (error) console.warn("[admin] histórico não gravado:", error.message);
}

function done(businessId: string, ok: string): AdminState {
  revalidatePath("/admin");
  revalidatePath(`/admin/${businessId}`);
  return { ok };
}

/** Libera um plano por X dias ou meses, sem cobrança. Soma ao que já estava pago. */
export async function grantPlan(_: AdminState, formData: FormData): Promise<AdminState> {
  const { email } = await requireAdmin();
  const businessId = String(formData.get("business_id") ?? "");
  const plan = getPlan(String(formData.get("plan") ?? ""));
  const amount = Number(formData.get("amount"));
  const unit = formData.get("unit") === "dias" ? "dias" : "meses";
  const note = String(formData.get("note") ?? "").trim().slice(0, 200);
  if (!businessId || !plan) return { error: "Escolha o plano." };
  if (!Number.isInteger(amount) || amount < 1 || amount > (unit === "dias" ? 730 : 24)) return { error: "Informe quanto tempo (1 a 24 meses ou 1 a 730 dias)." };
  try {
    const { sub } = await load(businessId);
    const now = new Date();
    const paid = sub?.paid_until ? new Date(sub.paid_until) : null;
    // Começa de hoje, ou do fim do que já estava pago (para não perder dias)
    const base = paid && paid > now ? paid : now;
    const until = new Date(base);
    if (unit === "meses") until.setMonth(until.getMonth() + amount);
    else until.setTime(until.getTime() + amount * DAY);
    await save(businessId, { plan: plan.id, period: "mensal", paid_until: until.toISOString() });
    const label = `${amount} ${unit === "dias" ? (amount === 1 ? "dia" : "dias") : amount === 1 ? "mês" : "meses"}`;
    await log(businessId, email, "liberou", `Plano ${plan.name} por ${label} (até ${fmt(until)})`, note);
    return done(businessId, `Pronto! Plano ${plan.name} liberado até ${fmt(until)}.`);
  } catch (e) {
    return { error: `Não deu certo: ${(e as Error).message}` };
  }
}

/** Corta o plano pago/liberado na hora (sem os 3 dias de tolerância). */
export async function endPlan(_: AdminState, formData: FormData): Promise<AdminState> {
  const { email } = await requireAdmin();
  const businessId = String(formData.get("business_id") ?? "");
  try {
    const past = new Date(Date.now() - (GRACE_DAYS + 1) * DAY);
    await save(businessId, { paid_until: past.toISOString() });
    await log(businessId, email, "encerrou", "Encerrou o plano pago/liberado");
    return done(businessId, "Plano encerrado. Se o teste grátis já acabou, a conta fica bloqueada até assinar.");
  } catch (e) {
    return { error: `Não deu certo: ${(e as Error).message}` };
  }
}

/** Muda o fim do teste grátis: +N dias, ou encerra hoje. */
export async function changeTrial(_: AdminState, formData: FormData): Promise<AdminState> {
  const { email } = await requireAdmin();
  const businessId = String(formData.get("business_id") ?? "");
  const end = formData.get("end") === "1";
  const days = Number(formData.get("days"));
  try {
    const { sub } = await load(businessId);
    const now = new Date();
    let until: Date;
    if (end) until = now;
    else {
      if (!Number.isInteger(days) || days < 1 || days > 365) return { error: "Informe de 1 a 365 dias." };
      const current = sub ? new Date(sub.trial_ends_at) : now;
      until = new Date(Math.max(current.getTime(), now.getTime()) + days * DAY);
    }
    await save(businessId, { trial_ends_at: until.toISOString() });
    await log(businessId, email, "teste", end ? "Encerrou o teste grátis" : `Teste grátis +${days} dias (até ${fmt(until)})`);
    return done(businessId, end ? "Teste grátis encerrado." : `Teste grátis vai até ${fmt(until)}.`);
  } catch (e) {
    return { error: `Não deu certo: ${(e as Error).message}` };
  }
}

/** Cortesia = grátis para sempre, sem limite de profissionais. */
export async function setCourtesy(_: AdminState, formData: FormData): Promise<AdminState> {
  const { email } = await requireAdmin();
  const businessId = String(formData.get("business_id") ?? "");
  const on = formData.get("on") === "1";
  try {
    await save(businessId, { courtesy: on });
    await log(businessId, email, "cortesia", on ? "Ligou cortesia (grátis para sempre)" : "Desligou cortesia");
    return done(businessId, on ? "Cortesia ligada: conta liberada sem cobrança." : "Cortesia desligada.");
  } catch (e) {
    return { error: `Não deu certo: ${(e as Error).message}` };
  }
}
