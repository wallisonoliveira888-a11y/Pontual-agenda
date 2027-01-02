import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { accessOf, loadSubscription } from "@/lib/subscription";
import { getPlan } from "@/lib/plans";
import { confirmVars, type ConfirmVars, type ReturnVars } from "@/lib/messages";
import type { Business } from "@/lib/types";

/*
 * Envio automático pela API oficial do WhatsApp (WhatsApp Cloud API, da Meta).
 * Um número do Pontual envia para os clientes de todos os estabelecimentos.
 *
 * Fica DESLIGADO até existirem estas variáveis na Vercel:
 *   WHATSAPP_TOKEN            token permanente (usuário do sistema no Meta Business)
 *   WHATSAPP_PHONE_NUMBER_ID  id do número do Pontual (WhatsApp Manager > API Setup)
 * Opcionais:
 *   WHATSAPP_TEMPLATE_CONFIRM  nome do modelo de confirmação (padrão: confirmacao_agendamento)
 *   WHATSAPP_TEMPLATE_REMINDER nome do modelo de lembrete (padrão: lembrete_horario)
 *   WHATSAPP_TEMPLATE_RETURN   nome do modelo de retorno (padrão: lembrete_retorno)
 *   WHATSAPP_TEMPLATE_LANG     idioma dos modelos (padrão: pt_BR)
 *   WHATSAPP_API_VERSION       versão da Graph API (padrão: v23.0)
 *
 *   WHATSAPP_BUSINESS_ACCOUNT_ID id da conta do WhatsApp, usado só na tela /admin/whatsapp
 *
 * Os textos dos modelos estão em src/lib/whatsappSetup.ts (a tela /admin/whatsapp cadastra na Meta).
 * Eles são fixos: a Meta só aceita como "Utilidade" (barato) um modelo com o assunto claro.
 * Um modelo com uma variável só, com o texto livre do dono, vira "Marketing" (perto de 9x mais caro).
 * O texto que o dono edita em Ajustes vale para o botão que abre o WhatsApp dele.
 */

export function whatsappConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

type Admin = ReturnType<typeof createAdminClient>;
export type MessageKind = "confirmation" | "reminder" | "return";

/** Mensagens automáticas por mês que o estabelecimento pode mandar agora (null = sem limite). */
async function monthlyAllowance(businessId: string, kind: MessageKind, admin: Admin): Promise<number | null> {
  const sub = await loadSubscription(admin, businessId);
  const access = accessOf(sub);
  if (access.state === "courtesy") return null;
  if (access.state === "blocked") return 0;
  const plan = getPlan(sub?.plan) ?? getPlan("premium")!; // teste grátis: igual ao Premium
  return kind === "return" ? plan.returnMessages : plan.whatsappMessages;
}

/** Celular brasileiro em formato internacional (55 + DDD + número), ou null se não for válido. */
export function toWhatsappNumber(phone: string | null | undefined): string | null {
  let d = (phone ?? "").replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = "55" + d;
  return /^55\d{10,11}$/.test(d) ? d : null;
}

/** A Meta não aceita variável vazia, quebra de linha, tab nem mais de 4 espaços seguidos. */
function param(text: string, max = 200): string {
  return text.replace(/\s+/g, " ").trim().slice(0, max) || "-";
}

export type SendResult = "sent" | "off" | "not_configured" | "no_phone" | "no_quota" | "failed";

/** Confere o limite do plano, manda o modelo e guarda no histórico. Nunca lança erro. */
async function sendTemplate(input: {
  businessId: string;
  appointmentId: string | null;
  kind: MessageKind;
  phone: string | null;
  template: string;
  params: string[];
}): Promise<SendResult> {
  try {
    if (!whatsappConfigured()) return "not_configured";
    const to = toWhatsappNumber(input.phone);
    if (!to) return "no_phone";

    const admin = createAdminClient();
    const log = (status: "sent" | "failed" | "no_quota", providerId: string | null, error: string | null) =>
      admin.from("whatsapp_messages").insert({
        business_id: input.businessId,
        appointment_id: input.appointmentId,
        kind: input.kind,
        to_phone: to,
        status,
        provider_message_id: providerId,
        error: error?.slice(0, 500) ?? null,
      });

    // O limite do plano vale para todas; o de retorno conta à parte, dentro dele
    const limits: { kind: MessageKind; max: number | null }[] = [
      { kind: "confirmation", max: await monthlyAllowance(input.businessId, "confirmation", admin) },
      ...(input.kind === "return" ? [{ kind: "return" as const, max: await monthlyAllowance(input.businessId, "return", admin) }] : []),
    ];
    const monthStart = startOfMonth();
    for (const { kind, max } of limits) {
      if (max === null) continue;
      let q = admin
        .from("whatsapp_messages")
        .select("id", { count: "exact", head: true })
        .eq("business_id", input.businessId)
        .eq("status", "sent")
        .gte("created_at", monthStart);
      if (kind === "return") q = q.eq("kind", "return");
      const { count, error } = await q;
      if (error || (count ?? 0) >= max) {
        // Lembretes tentam de novo a cada 10 minutos: não enche o histórico com a mesma recusa
        if (input.kind === "confirmation") await log("no_quota", null, error?.message ?? "Limite do plano atingido");
        return "no_quota";
      }
    }

    const version = process.env.WHATSAPP_API_VERSION || "v23.0";
    const res = await fetch(`https://graph.facebook.com/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name: input.template,
          language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "pt_BR" },
          components: [{ type: "body", parameters: input.params.map((text) => ({ type: "text", text: param(text) })) }],
        },
      }),
      signal: AbortSignal.timeout(10000),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      await log("failed", null, body?.error?.message ?? `HTTP ${res.status}`);
      return "failed";
    }
    await log("sent", body?.messages?.[0]?.id ?? null, null);
    return "sent";
  } catch (e) {
    console.error(`WhatsApp: falha ao enviar (${input.kind})`, e);
    return "failed";
  }
}

/** Dia 1 do mês atual, meia-noite em Brasília. */
function startOfMonth(): string {
  const brasilia = new Date(Date.now() - 3 * 3600000);
  return new Date(Date.UTC(brasilia.getUTCFullYear(), brasilia.getUTCMonth(), 1, 3)).toISOString();
}

/** Contato do estabelecimento para o fim da mensagem (as respostas chegam no número do Pontual, não no dele). */
const contactOf = (phone: string, business: string) => phone || business;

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

function appointmentParams(input: ConfirmInput): string[] {
  const b = input.business;
  const v: ConfirmVars = confirmVars({
    customerName: input.customerName,
    startsAt: input.startsAt,
    timezone: b.timezone,
    services: input.services,
    professional: input.professional,
    businessName: b.name,
    address: b.address,
    phone: b.phone,
  });
  // A domicílio, o endereço vai junto do serviço (o modelo aprovado pela Meta é fixo)
  const service = input.customerAddress ? `${v.servico}, no seu endereço (${input.customerAddress})` : v.servico;
  return [v.nome, v.estabelecimento, v.data, v.hora, service, v.profissional, contactOf(v.telefone, b.name)];
}

/**
 * Manda a confirmação do agendamento pelo número do Pontual.
 * Nunca lança erro: o agendamento já foi salvo e não pode falhar por causa da mensagem.
 */
export async function sendConfirmation(input: ConfirmInput): Promise<SendResult> {
  if (input.business.whatsapp_confirm_enabled === false) return "off";
  return sendTemplate({
    businessId: input.business.id,
    appointmentId: input.appointmentId,
    kind: "confirmation",
    phone: input.phone,
    template: process.env.WHATSAPP_TEMPLATE_CONFIRM || "confirmacao_agendamento",
    params: appointmentParams(input),
  });
}

/** Lembrete antes do horário. */
export async function sendReminder(input: ConfirmInput): Promise<SendResult> {
  return sendTemplate({
    businessId: input.business.id,
    appointmentId: input.appointmentId,
    kind: "reminder",
    phone: input.phone,
    template: process.env.WHATSAPP_TEMPLATE_REMINDER || "lembrete_horario",
    params: appointmentParams(input),
  });
}

/** Lembrete para voltar (faz X dias que não vem). */
export async function sendReturn(input: { businessId: string; phone: string | null; vars: ReturnVars }): Promise<SendResult> {
  const v = input.vars;
  return sendTemplate({
    businessId: input.businessId,
    appointmentId: null,
    kind: "return",
    phone: input.phone,
    template: process.env.WHATSAPP_TEMPLATE_RETURN || "lembrete_retorno",
    params: [v.nome, v.dias, v.estabelecimento, v.link, contactOf(v.telefone, v.estabelecimento)],
  });
}
