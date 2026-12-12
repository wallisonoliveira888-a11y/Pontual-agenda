export const UNITS = [
  { value: "un", label: "unidade", short: "un" },
  { value: "ml", label: "ml", short: "ml" },
  { value: "g", label: "gramas", short: "g" },
] as const;

export type Product = {
  id: string;
  business_id: string;
  name: string;
  unit: "un" | "ml" | "g";
  stock_qty: number;
  min_qty: number;
  unit_cost_cents: number;
  active: boolean;
  // Venda (migração 012; pode faltar)
  for_sale?: boolean;
  sale_price_cents?: number | null;
};

export function unitShort(u: string) {
  return UNITS.find((x) => x.value === u)?.short ?? u;
}

/** Custo em centavos (pode ter fração) -> "0,06" / "0,0035" para o campo de R$. */
export function costInputValue(cents: number) {
  const reais = cents / 100;
  const txt = reais.toFixed(4).replace(/0{1,2}$/, "");
  return txt.replace(".", ",");
}

/** Custo por unidade para mostrar: R$ 0,06 ou R$ 0,0035 */
export function formatUnitCost(cents: number) {
  return "R$ " + costInputValue(Number(cents));
}

/** "10", "2,5" -> número. Vazio -> null. Inválido -> NaN. */
export function parseQty(input: FormDataEntryValue | null): number | null {
  const raw = String(input ?? "").replace(/\s/g, "").replace(",", ".");
  if (!raw) return null;
  const v = Number(raw);
  return Number.isFinite(v) ? Math.round(v * 100) / 100 : NaN;
}

export function formatQty(q: number | string, unit: string) {
  const n = Number(q);
  return `${n.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} ${unitShort(unit)}`;
}

export const MOVEMENT_LABEL: Record<string, string> = {
  entrada: "Entrada",
  consumo: "Usado no serviço",
  ajuste: "Ajuste de contagem",
  venda: "Venda",
};
