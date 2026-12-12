"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/owner";
import { localToDate } from "@/lib/time";
import type { Schedule } from "@/lib/types";
import { accessOf, loadSubscription, professionalLimit } from "@/lib/subscription";

export type ActionState = { error?: string; ok?: number } | undefined;
const TIME = /^\d{2}:\d{2}$/;

export async function saveProfessional(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, business } = await requireBusiness();
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Informe o nome." };

  const schedule: Schedule = {};
  for (let d = 0; d < 7; d++) {
    const open = formData.get(`open_${d}`) === "on";
    const start = String(formData.get(`start_${d}`) ?? "");
    const end = String(formData.get(`end_${d}`) ?? "");
    const bs = String(formData.get(`break_start_${d}`) ?? "");
    const be = String(formData.get(`break_end_${d}`) ?? "");
    if (!open) { schedule[d] = { open: false, start, end, break_start: bs, break_end: be }; continue; }
    if (!TIME.test(start) || !TIME.test(end) || start >= end) return { error: "Confira os horários de entrada e saída." };
    if ((bs && !be) || (!bs && be) || (bs && be && (bs >= be || bs < start || be > end)))
      return { error: "Confira o horário de almoço/intervalo (precisa estar dentro do expediente)." };
    schedule[d] = { open: true, start, end, ...(bs && be ? { break_start: bs, break_end: be } : {}) };
  }

  const payload: Record<string, unknown> = { name, schedule, active: formData.get("active") === "on" };
  if (business.commissions_enabled && formData.has("commission_percent")) {
    const pct = Number(String(formData.get("commission_percent") ?? "0").replace(",", ".").replace("%", "").trim() || "0");
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) return { error: "A comissão precisa ser de 0 a 100%." };
    payload.commission_percent = Math.round(pct * 100) / 100;
  }
  if (business.commissions_enabled && business.sales_enabled && formData.has("product_commission_percent")) {
    const pct = Number(String(formData.get("product_commission_percent") ?? "0").replace(",", ".").replace("%", "").trim() || "0");
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) return { error: "A comissão em produtos precisa ser de 0 a 100%." };
    payload.product_commission_percent = Math.round(pct * 100) / 100;
  }
  const id = String(formData.get("id") ?? "");

  // Limite de profissionais do plano
  if (!id || payload.active) {
    const sub = await loadSubscription(supabase, business.id);
    const limit = professionalLimit(sub, accessOf(sub));
    if (limit !== null) {
      let q = supabase.from("professionals").select("id", { count: "exact", head: true }).eq("business_id", business.id).eq("active", true);
      if (id) q = q.neq("id", id);
      const { count } = await q;
      if ((count ?? 0) >= limit) {
        return { error: `Seu plano permite até ${limit} profissiona${limit === 1 ? "l" : "is"} ativo${limit === 1 ? "" : "s"}. Para adicionar mais, troque de plano em "Plano".` };
      }
    }
  }
  if (id) {
    const { error } = await supabase.from("professionals").update(payload).eq("id", id).eq("business_id", business.id);
    if (error) return { error: error.message };
  } else {
    const { count } = await supabase.from("professionals").select("id", { count: "exact", head: true }).eq("business_id", business.id);
    const { error } = await supabase.from("professionals").insert({ ...payload, active: true, business_id: business.id, sort: count ?? 0 });
    if (error) return { error: error.message };
  }
  revalidatePath("/painel/equipe");
  return { ok: Date.now() };
}

export async function deleteProfessional(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  const { count } = await supabase.from("professionals").select("id", { count: "exact", head: true }).eq("business_id", business.id);
  if ((count ?? 0) <= 1) return;
  await supabase.from("professionals").delete().eq("id", String(formData.get("id"))).eq("business_id", business.id);
  revalidatePath("/painel/equipe");
}

export async function addBlock(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, business } = await requireBusiness();
  const professionalId = String(formData.get("professional_id"));
  const date = String(formData.get("date") ?? "");
  const dateEnd = String(formData.get("date_end") ?? "") || date;
  const allDay = formData.get("all_day") === "on";
  const start = allDay ? "00:00" : String(formData.get("start") ?? "");
  const end = allDay ? "23:59" : String(formData.get("end") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !TIME.test(start) || !TIME.test(end)) return { error: "Preencha data e horário." };
  const startsAt = localToDate(date, start, business.timezone);
  const endsAt = localToDate(dateEnd, end, business.timezone);
  if (endsAt <= startsAt) return { error: "O fim precisa ser depois do início." };
  const { error } = await supabase.from("blocks").insert({
    business_id: business.id,
    professional_id: professionalId,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    reason: String(formData.get("reason") ?? "").trim() || null,
  });
  if (error) return { error: error.message };
  revalidatePath("/painel/equipe");
  return { ok: Date.now() };
}

export async function deleteBlock(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  await supabase.from("blocks").delete().eq("id", String(formData.get("id"))).eq("business_id", business.id);
  revalidatePath("/painel/equipe");
}
