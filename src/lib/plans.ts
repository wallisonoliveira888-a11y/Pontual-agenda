// Planos, preços e descontos da assinatura do Pontual.
// Para mudar preço ou desconto, é só mudar aqui (vale para novas cobranças).

export type PlanId = "basico" | "profissional" | "premium" | "rede";
export type PeriodId = "mensal" | "trimestral" | "semestral" | "anual";

/** Funções extras liberadas por plano (o resto do app vale para todos). */
export type ModuleId = "finance" | "reviews" | "reports" | "commissions" | "sales" | "stock" | "packages" | "loyalty" | "gallery" | "reminders";

export const MODULE_NAMES: Record<ModuleId, string> = {
  finance: "Caixa, finalizar o dia e despesas/lucro",
  reviews: "Avaliação do atendimento",
  reports: "Relatórios",
  commissions: "Comissão dos profissionais",
  sales: "Venda de produtos",
  stock: "Estoque e ficha de consumo",
  packages: "Pacotes e planos mensais",
  loyalty: "Programa de fidelidade",
  gallery: "Fotos de antes e depois no link",
  reminders: "Lembretes pelo WhatsApp",
};

export const ALL_MODULES = Object.keys(MODULE_NAMES) as ModuleId[];

export type Plan = {
  id: PlanId;
  name: string;
  monthlyCents: number;
  /** null = sem limite */
  maxProfessionals: number | null;
  /** Mensagens de WhatsApp por mês (0 = sem WhatsApp) */
  whatsappMessages: number;
  /** Dessas, quantas podem ser de "volte a marcar" (a Meta cobra como marketing, perto de 9x mais caro) */
  returnMessages: number;
  /** Funções extras incluídas */
  modules: ModuleId[];
  features: string[];
  /** Plano sem compra pelo site: "fale conosco" */
  contactOnly?: boolean;
  highlight?: boolean;
};

export const PLANS: Plan[] = [
  {
    id: "basico",
    name: "Básico",
    monthlyCents: 3900,
    maxProfessionals: 1,
    whatsappMessages: 0,
    returnMessages: 0,
    modules: ["reviews", "gallery"],
    features: ["1 profissional", "Agenda e link de agendamento", "Fotos de antes e depois no link", "Cliente fixo e ficha do cliente", "Avaliação do atendimento", "Sem caixa, despesas e lucro", "Sem lembretes por WhatsApp"],
  },
  {
    id: "profissional",
    name: "Profissional",
    monthlyCents: 8900,
    maxProfessionals: 3,
    whatsappMessages: 500,
    returnMessages: 50,
    modules: ["finance", "reviews", "reports", "commissions", "sales", "gallery", "reminders"],
    features: ["Até 3 profissionais", "500 mensagens de WhatsApp por mês", "Lembrete de horário e de retorno pelo WhatsApp", "Caixa, finalizar o dia, despesas e lucro", "Comissões, relatórios e venda de produtos", "Tudo do Básico"],
  },
  {
    id: "premium",
    name: "Premium",
    monthlyCents: 9900,
    maxProfessionals: 5,
    whatsappMessages: 1000,
    returnMessages: 100,
    modules: ALL_MODULES,
    features: ["Até 5 profissionais", "1.000 mensagens de WhatsApp por mês", "Estoque, pacotes e planos, fidelidade", "Tudo do Profissional"],
    highlight: true,
  },
  {
    id: "rede",
    name: "Rede",
    monthlyCents: 19900,
    maxProfessionals: null,
    whatsappMessages: 3000,
    returnMessages: 300,
    modules: ALL_MODULES,
    features: ["Profissionais ilimitados", "Mais de uma unidade", "3.000 mensagens de WhatsApp por mês"],
    contactOnly: true,
  },
];

export type Period = {
  id: PeriodId;
  label: string;
  months: number;
  /** Quantos meses a pessoa paga (ex.: anual = paga 10, leva 12) */
  paidMonths: number;
  /** Desconto em % sobre o total (usado quando não é "meses grátis") */
  discountPercent: number;
  /** Texto curto do desconto */
  badge?: string;
};

export const PERIODS: Period[] = [
  { id: "mensal", label: "Mensal", months: 1, paidMonths: 1, discountPercent: 0 },
  { id: "trimestral", label: "Trimestral", months: 3, paidMonths: 3, discountPercent: 5, badge: "5% de desconto" },
  { id: "semestral", label: "Semestral", months: 6, paidMonths: 5, discountPercent: 0, badge: "1 mês grátis" },
  { id: "anual", label: "Anual", months: 12, paidMonths: 10, discountPercent: 0, badge: "2 meses grátis" },
];

/** Dias de teste grátis para estabelecimento novo (o banco também usa 14). */
export const TRIAL_DAYS = 14;
/** Dias de tolerância depois do vencimento antes de bloquear (o banco também usa 3). */
export const GRACE_DAYS = 3;
/** Limite de profissionais durante o teste grátis (igual ao Premium). */
export const TRIAL_MAX_PROFESSIONALS = 5;

export function getPlan(id: string | null | undefined): Plan | undefined {
  return PLANS.find((p) => p.id === id);
}
export function getPeriod(id: string | null | undefined): Period | undefined {
  return PERIODS.find((p) => p.id === id);
}

/** Valor total cobrado por um plano num período, em centavos. */
export function priceFor(plan: Plan, period: Period): number {
  const full = plan.monthlyCents * period.paidMonths;
  return Math.round((full * (100 - period.discountPercent)) / 100);
}

/** Primeiro plano (o mais barato) que inclui a função. */
export function planWith(module: ModuleId): Plan | undefined {
  return PLANS.find((p) => !p.contactOnly && p.modules.includes(module));
}
