"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/owner";
import { availableSlots } from "@/lib/availability";
import { localToDate } from "@/lib/time";

export async function ownerSlots(date: string, serviceIds: string[], professionalId: string) {
  const { supabase, business } = await requireBusiness();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || serviceIds.length === 0) return [];
  const { slots } = await availableSlots(supabase, business, { date, serviceIds, professionalId, ignoreAdvanceRules: true });
  // No painel mostramos até horários "em cima da hora" (mas não no passado)
  const now = Date.now();
  return slots.filter((s) => localToDate(date, s.time, business.timezone).getTime() > now - 60 * 60000).map((s) => s.time);
}

export type NewState = { error?: string; conflict?: boolean } | undefined;

export async function createOwnerAppointment(_: NewState, formData: FormData): Promise<NewState> {
  const { supabase, business } = await requireBusiness();
  const date = String(formData.get("date") ?? "");
  const time = String(formData.get("time") ?? "");
  const serviceIds = formData.getAll("service_ids").map(String);
  if (serviceIds.length === 0) return { error: "Escolha pelo menos um serviço." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return { error: "Escolha a data e o horário." };
  const force = formData.get("force") === "on";

  const { error } = await supabase.rpc("owner_book", {
    p_professional_id: String(formData.get("professional_id")),
    p_service_ids: serviceIds,
    p_starts_at: localToDate(date, time, business.timezone).toISOString(),
    p_name: String(formData.get("name") ?? ""),
    p_phone: String(formData.get("phone") ?? ""),
    p_notes: String(formData.get("notes") ?? ""),
    p_force: force,
  });
  if (error) {
    if (error.message.startsWith("CONFLITO")) {
      return { error: "Já tem cliente nesse horário. Marque “Encaixar mesmo assim” se quiser marcar por cima.", conflict: true };
    }
    return { error: error.message };
  }
  revalidatePath("/painel");
  redirect(`/painel?d=${date}`);
}

export type CustomerHit = { id: string; name: string; phone: string };

/** Busca rápida nos clientes já cadastrados (nome ou telefone) para preencher o Novo horário. */
export async function searchCustomers(query: string): Promise<CustomerHit[]> {
  const { supabase, business } = await requireBusiness();
  const q = query.trim().replace(/[%_,()*\\]/g, " ").trim();
  if (q.length < 2) return [];
  const digits = q.replace(/\D/g, "");
  const isPhone = /^[\d\s().+-]+$/.test(q) && digits.length >= 3;
  const filter = isPhone
    ? `phone.ilike.%${digits.length > 11 && digits.startsWith("55") ? digits.slice(2) : digits}%`
    : `name.ilike.%${q}%`;
  const { data } = await supabase
    .from("customers")
    .select("id, name, phone")
    .eq("business_id", business.id)
    .or(filter)
    .order("name")
    .limit(6)
    .returns<CustomerHit[]>();
  return (data ?? []).map((c) => ({ ...c, phone: c.phone.startsWith("sem-telefone") ? "" : c.phone }));
}
