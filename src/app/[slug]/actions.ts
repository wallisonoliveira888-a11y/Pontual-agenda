"use server";

import { getBusinessBySlug } from "./data";
import { availableSlots } from "@/lib/availability";
import { addDays, dateKey, localToDate } from "@/lib/time";
import { businessHasModule, businessIsActive } from "@/lib/active";
import { after } from "next/server";
import { sendConfirmation } from "@/lib/whatsapp";
import type { PublicLoyalty } from "@/lib/loyalty";
import { getSegment } from "@/lib/segments";
import type { Prepay } from "@/lib/pix";
import { cleanAddress } from "@/lib/address";
import { createAdminClient } from "@/lib/supabase/admin";

export async function publicSlots(slug: string, date: string, serviceIds: string[], professionalId: string | null) {
  const { supabase, business } = await getBusinessBySlug(slug);
  if (!business || business.booking_mode === "off") return { times: [], nextDate: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !serviceIds.length) return { times: [], nextDate: null };
  const opts = { serviceIds, professionalId: business.allow_choose_professional ? professionalId : null };
  const { slots } = await availableSlots(supabase, business, { ...opts, date });
  if (slots.length) return { times: slots.map((s) => s.time), nextDate: null };

  // Lotado: procura o próximo dia com horário livre
  const last = dateKey(new Date(Date.now() + business.max_advance_days * 86400000), business.timezone);
  let d = date;
  for (let i = 0; i < 21; i++) {
    d = addDays(d, 1);
    if (d > last) break;
    const next = await availableSlots(supabase, business, { ...opts, date: d });
    if (next.slots.length) return { times: [], nextDate: d };
  }
  return { times: [], nextDate: null };
}

export type BookResult =
  | { ok: true; status: string; professional: string; startsAt: string; endsAt: string; services: string; priceCents: number | null; loyalty: PublicLoyalty | null; prepay: Prepay | null }
  | { ok: false; error: string };

export async function bookAppointment(input: {
  slug: string;
  date: string;
  time: string;
  serviceIds: string[];
  professionalId: string | null;
  name: string;
  phone: string;
  /** Resposta da pergunta a mais do ramo (ex.: veículo e placa) */
  extra?: string;
  /** Endereço do cliente, quando ele quer o atendimento a domicílio */
  address?: string;
}): Promise<BookResult> {
  const { supabase, business } = await getBusinessBySlug(input.slug);
  if (!business) return { ok: false, error: "Estabelecimento não encontrado." };
  if (!(await businessIsActive(supabase, business.id))) {
    return { ok: false, error: "O agendamento online está indisponível no momento. Fale direto com o estabelecimento." };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !/^\d{2}:\d{2}$/.test(input.time)) {
    return { ok: false, error: "Escolha um horário." };
  }
  // Atendimento a domicílio: o dono liga em Ajustes (só a domicílio, ou o cliente escolhe)
  const homeMode = business.home_service_mode ?? "off";
  const atHome = homeMode === "only" || (homeMode === "both" && input.address !== undefined);
  const address = atHome ? cleanAddress(input.address) : null;
  if (atHome && !address) return { ok: false, error: "Informe o endereço completo, com número e bairro." };

  const { data, error } = await supabase.rpc(address ? "book_appointment_home" : "book_appointment", {
    p_slug: business.slug,
    p_professional_id: input.professionalId,
    p_service_ids: input.serviceIds,
    p_starts_at: localToDate(input.date, input.time, business.timezone).toISOString(),
    p_name: input.name,
    p_phone: input.phone,
    ...(address ? { p_address: address } : {}),
  });
  if (error) return { ok: false, error: error.message };
  // Pergunta a mais do ramo (ex.: veículo e placa): vai para a observação do horário, que aparece na agenda
  const extraQ = getSegment(business.business_type).bookingExtra;
  const extra = (input.extra ?? "").trim().slice(0, 120);
  if (extraQ && extra && data?.id) {
    try {
      const { error: notesError } = await createAdminClient().from("appointments")
        .update({ notes: `${extraQ.notePrefix}: ${extra}` })
        .eq("id", data.id).eq("business_id", business.id);
      if (notesError) console.error("Agendamento: não gravou a observação do ramo", notesError.message);
    } catch {
      // sem a chave de serviço o horário fica marcado do mesmo jeito, só sem a observação
    }
  }
  // Confirmação automática no WhatsApp do cliente (só quando o horário já fica confirmado;
  // no modo "o cliente pede e eu confirmo", vai quando o dono aceitar). Roda depois da resposta.
  if (data.status === "confirmed") {
    after(() => sendConfirmation({
      business,
      appointmentId: data.id,
      customerName: input.name,
      phone: input.phone,
      startsAt: data.starts_at,
      services: data.services,
      professional: data.professional,
      customerAddress: address,
    }));
  }
  // Cartão fidelidade do cliente (se o estabelecimento usa)
  const loyalty = business.loyalty_enabled && (await businessHasModule(business.id, "loyalty"))
    ? ((await supabase.rpc("public_loyalty", { p_slug: business.slug, p_phone: input.phone })).data as PublicLoyalty | null)
    : null;
  return {
    ok: true,
    loyalty,
    prepay: data.prepay ?? null,
    status: data.status,
    professional: data.professional,
    startsAt: data.starts_at,
    endsAt: data.ends_at,
    services: data.services,
    priceCents: data.price_cents,
  };
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function prepayCall(fn: "public_prepay" | "prepay_informed", slug: string, id: string): Promise<Prepay | null> {
  if (!UUID.test(id)) return null;
  const { supabase, business } = await getBusinessBySlug(slug);
  if (!business) return null;
  const { data, error } = await supabase.rpc(fn, { p_appointment_id: id });
  const prepay = data as Prepay | null;
  return error || prepay?.business_id !== business.id ? null : prepay;
}

/** Situação de uma reserva que espera o Pix (para quando o cliente volta do aplicativo do banco). */
export async function getPrepay(slug: string, id: string) {
  return prepayCall("public_prepay", slug, id);
}

/** Cliente avisou que fez o Pix: o dono confere e confirma na agenda. */
export async function informPrepay(slug: string, id: string) {
  return prepayCall("prepay_informed", slug, id);
}
