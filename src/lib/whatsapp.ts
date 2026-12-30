import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { accessOf, loadSubscription } from "@/lib/subscription";
import { getPlan } from "@/lib/plans";
import { confirmVars, renderConfirm } from "@/lib/messages";
import type { Business } from "@/lib/types";

/*
 * Envio automático pela API oficial do WhatsApp (WhatsApp Cloud API, da Meta).
 * Um número do Pontual envia para os clientes de todos os estabelecimentos.
 *
 * Fica DESLIGADO até existirem estas variáveis na Vercel:
 *   WHATSAPP_TOKEN            token permanente (usuário do sistema no Meta Business)
 *   WHATSAPP_PHONE_NUMBER_ID  id do número do Pontual (WhatsApp Manager > API Setup)
 * Opcionais:
 *   WHATSAPP_TEMPLATE_CONFIRM nome do modelo aprovado (padrão: confirmacao_agendamento)
 *   WHATSAPP_TEMPLATE_LANG    idioma do modelo (padrão: pt_BR)
 *   WHATSAPP_API_VERSION      versão da Graph API (padrão: v23.0)
 *
 * Modelo a cadastrar na Meta (categoria Utilidade, idioma Português (BR)):
 *   Confirmação de agendamento 📅
 *
 *   {{1}}
 *
 *   Agendamento feito em {{2}} pelo Pontual Agenda.
 * {{1}} = o texto que o dono escreveu em Ajustes (em uma linha só, a Meta não aceita quebra de linha aqui)
 * {{2}} = nome do estabelecimento
 */

export function whatsappConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

/** Mensagens automáticas por mês que o estabelecimento pode mandar agora (null = sem limite). */
async function monthlyAllowance(businessId: string, admin: ReturnType<typeof createAdminClient>): Promise<number | null> {
  const sub = await loadSubscription(admin, businessId);
  const access = accessOf(sub);
  if (access.state === "courtesy") return null;
  if (access.state === "blocked") return 0;
  const plan = getPlan(sub?.plan);
  if (!plan) return getPlan("premium")!.whatsappMessages; // teste grátis: igual ao Premium
  return plan.whatsappMessages;
}

/** Celular brasileiro em formato internacional (55 + DDD + número), ou null se não for válido. */
export function toWhatsappNumber(phone: string | null | undefined): string | null {
  let d = (phone ?? "").replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = "55" + d;
  return /^55\d{10,11}$/.test(d) ? d : null;
}

/** A Meta não aceita quebra de linha, tab nem mais de 4 espaços seguidos dentro de uma variável. */
function oneLine(text: string, max = 900): string {
  return text
    .split("\n").map((l) => l.trim()).filter(Boolean).join("  ")
    .replace(/\t/g, " ").replace(/ {4,}/g, "   ")
    .slice(0, max);
}

export type ConfirmInput = {
  business: Business;
  appointmentId: string;
  customerName: string;
  phone: string | null;
  startsAt: string;
  services: string;
  professional: string;
  /** Endereço do cliente, no atendimento a domicílio */
  customerAddress?: string | null;
};

export type SendResult = "sent" | "off" | "not_configured" | "no_phone" | "no_quota" | "failed";

/**
 * Manda a confirmação do agendamento pelo número do Pontual.
 * Nunca lança erro: o agendamento já foi salvo e não pode falhar por causa da mensagem.
 */
export async function sendConfirmation(input: ConfirmInput): Promise<SendResult> {
  try {
    const b = input.business;
    if (b.whatsapp_confirm_enabled === false) return "off";
    if (!whatsappConfigured()) return "not_configured";
    const to = toWhatsappNumber(input.phone);
    if (!to) return "no_phone";

    const admin = createAdminClient();
    const allowance = await monthlyAllowance(b.id, admin);
    if (allowance !== null) {
      const monthStart = new Date();
      monthStart.setUTCDate(1);
      monthStart.setUTCHours(3, 0, 0, 0); // meia-noite em Brasília
      const { count, error } = await admin
        .from("whatsapp_messages")
        .select("id", { count: "exact", head: true })
        .eq("business_id", b.id)
        .eq("status", "sent")
        .gte("created_at", monthStart.toISOString());
      if (error || (count ?? 0) >= allowance) {
        await log(admin, input, to, "no_quota", null, error?.message ?? "Limite do plano atingido");
        return "no_quota";
      }
    }

    const text = renderConfirm(b.whatsapp_confirm_text, confirmVars({
      customerName: input.customerName,
      startsAt: input.startsAt,
      timezone: b.timezone,
      services: input.services,
      professional: input.professional,
      businessName: b.name,
      address: b.address,
      phone: b.phone,
      customerAddress: input.customerAddress,
    }));

    const version = process.env.WHATSAPP_API_VERSION || "v23.0";
    const res = await fetch(`https://graph.facebook.com/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name: process.env.WHATSAPP_TEMPLATE_CONFIRM || "confirmacao_agendamento",
          language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "pt_BR" },
          components: [{
            type: "body",
            parameters: [
              { type: "text", text: oneLine(text) },
              { type: "text", text: oneLine(b.name, 80) },
            ],
          }],
        },
      }),
      signal: AbortSignal.timeout(10000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      await log(admin, input, to, "failed", null, body?.error?.message ?? `HTTP ${res.status}`);
      return "failed";
    }
    await log(admin, input, to, "sent", body?.messages?.[0]?.id ?? null, null);
    return "sent";
  } catch (e) {
    console.error("WhatsApp: falha ao enviar confirmação", e);
    return "failed";
  }
}

async function log(
  admin: ReturnType<typeof createAdminClient>,
  input: ConfirmInput,
  to: string,
  status: string,
  providerId: string | null,
  error: string | null,
) {
  await admin.from("whatsapp_messages").insert({
    business_id: input.business.id,
    appointment_id: input.appointmentId,
    kind: "confirmation",
    to_phone: to,
    status,
    provider_message_id: providerId,
    error: error?.slice(0, 500) ?? null,
  });
}
