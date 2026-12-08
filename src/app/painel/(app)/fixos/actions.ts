"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/owner";

export type FixoState = { error?: string; ok?: number } | undefined;

export async function saveRecurring(_: FixoState, formData: FormData): Promise<FixoState> {
  const { supabase } = await requireBusiness();
  const serviceIds = formData.getAll("service_ids").map(String);
  const startDate = String(formData.get("start_date") ?? "");
  const time = String(formData.get("time") ?? "");
  const endDate = String(formData.get("end_date") ?? "");
  if (!serviceIds.length) return { error: "Escolha pelo menos um serviço." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{2}:\d{2}$/.test(time)) return { error: "Escolha a primeira data e o horário." };

  const { error } = await supabase.rpc("owner_save_recurring", {
    p_id: String(formData.get("id") ?? "") || null,
    p_professional_id: String(formData.get("professional_id")),
    p_service_ids: serviceIds,
    p_start_date: startDate,
    p_time: time,
    p_interval_weeks: Number(formData.get("interval_weeks") ?? 1),
    p_end_date: endDate || null,
    p_name: String(formData.get("name") ?? ""),
    p_phone: String(formData.get("phone") ?? ""),
    p_notes: String(formData.get("notes") ?? ""),
  });
  if (error) return { error: error.message };

  // Se veio de um horário da agenda, o horário antigo some para não ficar repetido
  const fromAppt = String(formData.get("from_appointment") ?? "");
  if (fromAppt) {
    await supabase.from("appointments").delete().eq("id", fromAppt).is("recurring_id", null).gt("starts_at", new Date().toISOString());
  }
  revalidatePath("/painel/fixos");
  revalidatePath("/painel");
  return { ok: Date.now() };
}

export async function endRecurring(formData: FormData) {
  const { supabase } = await requireBusiness();
  await supabase.rpc("owner_end_recurring", { p_id: String(formData.get("id")) });
  revalidatePath("/painel/fixos");
  revalidatePath("/painel");
}

export async function setOccurrence(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  const status = formData.get("status") === "cancelled" ? "cancelled" : "confirmed";
  await supabase.from("appointments").update({ status }).eq("id", String(formData.get("id"))).eq("business_id", business.id);
  revalidatePath("/painel/fixos");
  revalidatePath("/painel");
}
