// Mensagem de confirmação do agendamento (WhatsApp).
// Usada no botão "Enviar confirmação" (WhatsApp do barbeiro) e no envio automático.

import { formatPhone } from "@/lib/format";
import { dateKey, timeLabel, weekdayName } from "@/lib/time";

export const DEFAULT_CONFIRM_TEXT = [
  "Olá, {nome}! ✅ Seu horário está confirmado.",
  "",
  "📅 {data} às {hora}",
  "✂️ {servico}",
  "💈 {profissional}",
  "📍 {estabelecimento}",
  "",
  "Precisa remarcar? Chame no WhatsApp {telefone}.",
].join("\n");

export const CONFIRM_TEXT_MAX = 600;

/** Palavras que o dono pode usar no texto (aparecem como botões em Ajustes). */
export const CONFIRM_VARIABLES = [
  ["nome", "Nome do cliente"],
  ["data", "Data"],
  ["hora", "Hora"],
  ["servico", "Serviço"],
  ["profissional", "Profissional"],
  ["estabelecimento", "Nome do estabelecimento"],
  ["endereco", "Endereço"],
  ["telefone", "WhatsApp do estabelecimento"],
] as const;

export type ConfirmVars = {
  nome: string;
  data: string;
  hora: string;
  servico: string;
  profissional: string;
  estabelecimento: string;
  endereco: string;
  telefone: string;
  /** Endereço do cliente, quando o atendimento é a domicílio */
  domicilio?: string;
};

/** Monta as variáveis a partir de um agendamento. */
export function confirmVars(input: {
  customerName: string;
  startsAt: string | Date;
  timezone: string;
  services: string;
  professional: string;
  businessName: string;
  address: string | null;
  phone: string | null;
  /** Atendimento a domicílio: {endereco} passa a ser o do cliente */
  customerAddress?: string | null;
}): ConfirmVars {
  const start = new Date(input.startsAt);
  const key = dateKey(start, input.timezone);
  const [, m, d] = key.split("-");
  const first = input.customerName.trim().split(/\s+/)[0] ?? "";
  return {
    nome: first,
    data: `${weekdayName(key)}, ${d}/${m}`,
    hora: timeLabel(start, input.timezone),
    servico: input.services,
    profissional: input.professional,
    estabelecimento: input.businessName,
    endereco: input.customerAddress || (input.address ?? ""),
    telefone: formatPhone(input.phone),
    domicilio: input.customerAddress ?? "",
  };
}

export function renderConfirm(template: string | null | undefined, vars: ConfirmVars): string {
  let text = template?.trim() ? template : DEFAULT_CONFIRM_TEXT;
  // A domicílio, o cliente confere o endereço na mensagem mesmo se o texto do dono não tiver {endereco}
  if (vars.domicilio && !/\{(endere[cç]o|domic[ií]lio)\}/i.test(text)) text += "\n\n🏠 Atendimento no seu endereço: {domicilio}";
  return renderText(text, vars);
}

/** Troca {nome}, {data}... pelo valor. Linha com um dado que não existe (ex.: sem endereço cadastrado) some. */
export function renderText(text: string, vars: Record<string, string | undefined>): string {
  const lines = text.split("\n").map((line) => {
    let emptied = false;
    const out = line.replace(/\{([\p{L}\w]+)\}/gu, (all, key: string) => {
      const k = key.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
      if (!(k in vars)) return all;
      if (!vars[k]) emptied = true;
      return vars[k] ?? "";
    });
    return emptied ? null : out;
  });
  return lines.filter((l) => l !== null).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Exemplo usado na pré-visualização em Ajustes. */
export const SAMPLE_VARS: ConfirmVars = {
  nome: "João",
  data: "sexta, 12/12",
  hora: "18:00",
  servico: "Corte + Barba",
  profissional: "Carlos",
  estabelecimento: "Seu estabelecimento",
  endereco: "Rua das Flores, 100",
  telefone: "(41) 99999-9999",
};

// --- Lembretes (Ajustes > Lembretes pelo WhatsApp) ---

export const DEFAULT_REMINDER_TEXT = [
  "Olá, {nome}! ⏰ Passando para lembrar do seu horário.",
  "",
  "📅 {data} às {hora}",
  "{servico} com {profissional}",
  "📍 {estabelecimento}",
  "",
  "Se não puder vir, me avise por aqui. Até já!",
].join("\n");

export const DEFAULT_RETURN_TEXT = [
  "Olá, {nome}! Já faz {dias} dias desde a sua última visita na {estabelecimento}. 😊",
  "",
  "Que tal marcar o próximo horário? É só escolher aqui:",
  "{link}",
].join("\n");

export const RETURN_VARIABLES = [
  ["nome", "Nome do cliente"],
  ["dias", "Dias sem vir"],
  ["estabelecimento", "Nome do estabelecimento"],
  ["link", "Link para agendar"],
  ["telefone", "WhatsApp do estabelecimento"],
] as const;

export type ReturnVars = { nome: string; dias: string; estabelecimento: string; link: string; telefone: string };

export function returnVars(input: { customerName: string; days: number; businessName: string; link: string; phone: string | null }): ReturnVars {
  return {
    nome: input.customerName.trim().split(/\s+/)[0] ?? "",
    dias: String(input.days),
    estabelecimento: input.businessName,
    link: input.link,
    telefone: formatPhone(input.phone),
  };
}

export function renderReminder(template: string | null | undefined, vars: ConfirmVars): string {
  return renderText(template?.trim() ? template : DEFAULT_REMINDER_TEXT, vars);
}

export function renderReturn(template: string | null | undefined, vars: ReturnVars): string {
  return renderText(template?.trim() ? template : DEFAULT_RETURN_TEXT, vars);
}
