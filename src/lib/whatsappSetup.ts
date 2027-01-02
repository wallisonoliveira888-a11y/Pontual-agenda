import "server-only";

// Ligação do número do Pontual na API oficial (tela /admin/whatsapp).
// Só usa o token que está na Vercel: ele nunca vai para o navegador.

export type TemplateDef = { name: string; label: string; category: "UTILITY" | "MARKETING"; text: string; sample: string[] };

const APPOINTMENT_SAMPLE = ["João", "Barbearia do Zé", "sexta, 12/12", "18:00", "Corte + Barba", "Carlos", "(41) 99999-9999"];

/** Modelos que o app usa. A ordem das variáveis é a mesma de src/lib/whatsapp.ts. */
export const TEMPLATES: TemplateDef[] = [
  {
    name: process.env.WHATSAPP_TEMPLATE_CONFIRM || "confirmacao_agendamento",
    label: "Confirmação do agendamento",
    category: "UTILITY",
    text: "Olá, {{1}}! Seu horário na {{2}} está confirmado.\n\n📅 {{3}} às {{4}}\nServiço: {{5}}\nProfissional: {{6}}\n\nPara remarcar ou cancelar, fale com o estabelecimento: {{7}}. Esta é uma mensagem automática do Pontual Agenda.",
    sample: APPOINTMENT_SAMPLE,
  },
  {
    name: process.env.WHATSAPP_TEMPLATE_REMINDER || "lembrete_horario",
    label: "Lembrete antes do horário",
    category: "UTILITY",
    text: "Olá, {{1}}! Lembrete do seu horário marcado na {{2}}.\n\n📅 {{3}} às {{4}}\nServiço: {{5}}\nProfissional: {{6}}\n\nSe não puder ir, avise o estabelecimento: {{7}}. Esta é uma mensagem automática do Pontual Agenda.",
    sample: APPOINTMENT_SAMPLE,
  },
  {
    name: process.env.WHATSAPP_TEMPLATE_RETURN || "lembrete_retorno",
    label: "Hora de voltar",
    category: "MARKETING",
    text: "Olá, {{1}}! Já faz {{2}} dias desde a sua última visita na {{3}}.\n\nQue tal marcar o próximo horário? Escolha o melhor dia aqui: {{4}}\n\nDúvidas ou não quer mais receber este lembrete? Fale com o estabelecimento: {{5}}. Mensagem automática do Pontual Agenda.",
    sample: ["João", "20", "Barbearia do Zé", "https://www.pontualagenda.com.br/barbearia-do-ze", "(41) 99999-9999"],
  },
];

export const LANG = process.env.WHATSAPP_TEMPLATE_LANG || "pt_BR";

export function setupVars() {
  return {
    token: Boolean(process.env.WHATSAPP_TOKEN),
    phoneId: process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || null,
    accountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim() || null,
  };
}

/** Chamada à Meta. Lança erro com o texto que a Meta devolveu. */
export async function graph<T>(path: string, body?: unknown): Promise<T> {
  const version = process.env.WHATSAPP_API_VERSION || "v23.0";
  const res = await fetch(`https://graph.facebook.com/${version}/${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const e = json?.error;
    throw new Error(e ? `${e.error_user_msg || e.error_data?.details || e.message}${e.code ? ` (código ${e.code})` : ""}` : `HTTP ${res.status}`);
  }
  return json as T;
}

export type NumberInfo = { display_phone_number?: string; verified_name?: string; name_status?: string; status?: string; quality_rating?: string };
export type TemplateInfo = { name: string; status: string; category: string; language: string; rejected_reason?: string };
