export const PAYMENT_METHODS = [
  { value: "dinheiro", label: "Dinheiro" },
  { value: "pix", label: "Pix" },
  { value: "cartao", label: "Cartão" },
  { value: "outro", label: "Outro" },
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number]["value"];

export function paymentLabel(v: string | null | undefined): string {
  if (v === "pacote") return "Pacote/plano";
  return PAYMENT_METHODS.find((m) => m.value === v)?.label ?? "Não informado";
}

export function isPaymentMethod(v: unknown): v is PaymentMethod {
  return PAYMENT_METHODS.some((m) => m.value === v);
}

/** Forma de pagamento de um atendimento: as normais ou "pacote" (usou o pacote/plano do cliente). */
export function isAppointmentPayment(v: unknown): v is PaymentMethod | "pacote" {
  return v === "pacote" || isPaymentMethod(v);
}

/** Valor que entrou no caixa por um atendimento concluído. */
export function revenueOf(a: { paid_cents: number | null; price_cents: number | null }): number {
  return a.paid_cents ?? a.price_cents ?? 0;
}
