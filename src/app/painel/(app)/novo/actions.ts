"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/owner";
import { availableSlots } from "@/lib/availability";
import { localToDate } from "@/lib/time";
import { cleanAddress } from "@/lib/address";
import { confirmVars, renderConfirm } from "@/lib/messages";
import { sendConfirmation, toWhatsappNumber, type SendResult } from "@/lib/whatsapp";

export async function ownerSlots(date: string, serviceIds: string[], professionalId: string) {
  const { supabase, business } = await requireBusiness();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || serviceIds.length === 0) return [];
  const { slots } = await availableSlots(supabase, business, { date, serviceIds, professionalId, ignoreAdvanceRules: true });
  // No painel mostramos até horários "em cima da hora" (mas não no passado)
  const now = Date.now();
  return slots.filter((s) => localToDate(date, s.time, business.timezone).getTime() > now - 60 * 60000).map((s) => s.time);
}

export type Booked = {
  date: string;
  customerName: string;
  /** Telefone com DDD (só dígitos), ou "" se não informado */
  phone: string;
  /** Texto da confirmação já preenchido (para o botão do WhatsApp) */
  message: string;
  /** Confirmação ligada em Ajustes? */
  confirmEnabled: boolean;
  /** Resultado do envio automático pelo número do Pontual */
  auto: SendResult;
  /** O horário foi marcado, mas o endereço não ficou salvo */
  addressFailed: boolean;
};

export type NewState = { error?: string; conflict?: boolean; booked?: Booked } | undefined;

export async function createOwnerAppointment(_: NewState, formData: FormData): Promise<NewState> {
  const { supabase, business } = await requireBusiness();
  const date = String(formData.get("date") ?? "");
  const time = String(formData.get("time") ?? "");
  const serviceIds = formData.getAll("service_ids").map(String);
  if (serviceIds.length === 0) return { error: "Escolha pelo menos um serviço." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return { error: "Escolha a data e o horário." };
  const force = formData.get("force") === "on";

  const typedAddress = (business.home_service_mode ?? "off") !== "off" ? String(formData.get("address") ?? "").trim() : "";
  const address = cleanAddress(typedAddress);
  if (typedAddress && !address) return { error: "O endereço está muito curto. Coloque rua, número e bairro." };

  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "");
  const professionalId = String(formData.get("professional_id"));
  const { data: apptId, error } = await supabase.rpc("owner_book", {
    p_professional_id: professionalId,
    p_service_ids: serviceIds,
    p_starts_at: localToDate(date, time, business.timezone).toISOString(),
    p_name: name,
    p_phone: phone,
    p_notes: String(formData.get("notes") ?? ""),
    p_force: force,
  });
  if (error) {
    if (error.message.startsWith("CONFLITO")) {
      return { error: "Já tem cliente nesse horário. Marque “Encaixar mesmo assim” se quiser marcar por cima.", conflict: true };
    }
    return { error: error.message };
  }
  const { error: addressError } = address
    ? await supabase.from("appointments").update({ customer_address: address }).eq("id", apptId).eq("business_id", business.id)
    : { error: null };
  revalidatePath("/painel");

  // Confirmação para o cliente
  const [{ data: appt }, { data: prof }] = await Promise.all([
    supabase.from("appointments").select("starts_at, services_label").eq("id", apptId).maybeSingle<{ starts_at: string; services_label: string }>(),
    supabase.from("professionals").select("name").eq("id", professionalId).maybeSingle<{ name: string }>(),
  ]);
  const startsAt = appt?.starts_at ?? localToDate(date, time, business.timezone).toISOString();
  const services = appt?.services_label ?? "";
  const confirmEnabled = business.whatsapp_confirm_enabled !== false;
  const message = renderConfirm(business.whatsapp_confirm_text, confirmVars({
    customerName: name, startsAt, timezone: business.timezone, services,
    professional: prof?.name ?? "", businessName: business.name, address: business.address, phone: business.phone, customerAddress: address,
  }));
  const auto = confirmEnabled && apptId
    ? await sendConfirmation({ business, appointmentId: String(apptId), customerName: name, phone, startsAt, services, professional: prof?.name ?? "", customerAddress: address })
    : "off";
  return {
    booked: { date, customerName: name, phone: toWhatsappNumber(phone) ?? "", message, confirmEnabled, auto, addressFailed: Boolean(addressError) },
  };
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
