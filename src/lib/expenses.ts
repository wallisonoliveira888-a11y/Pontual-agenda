import { addDays } from "./time";

export const EXPENSE_CATEGORIES = [
  { value: "aluguel", label: "Aluguel" },
  { value: "contas", label: "Água, luz e internet" },
  { value: "produtos", label: "Produtos e material" },
  { value: "pessoal", label: "Salários e comissões" },
  { value: "equipamentos", label: "Equipamentos" },
  { value: "marketing", label: "Divulgação" },
  { value: "impostos", label: "Impostos e taxas" },
  { value: "outros", label: "Outros" },
] as const;

export function categoryLabel(v: string): string {
  if (v === "comissoes") return "Comissões";
  if (v === "material") return "Material e produtos (custo)";
  return EXPENSE_CATEGORIES.find((c) => c.value === v)?.label ?? "Outros";
}

export type FixedExpense = {
  id: string;
  description: string;
  category: string;
  amount_cents: number;
  day_of_month: number;
  starts_on: string;
  ends_on: string | null;
};

export type ExpenseItem = { id: string; description: string; category: string; amount_cents: number; date: string; fixed: boolean };

function lastDayOfMonth(y: number, m: number) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate(); // m = 1..12
}

/** Despesas fixas que caem entre [from, to) (datas "YYYY-MM-DD"). Dia 31 num mês de 30 dias vira dia 30. */
export function fixedOccurrences(fixed: FixedExpense[], from: string, to: string): ExpenseItem[] {
  const out: ExpenseItem[] = [];
  const last = addDays(to, -1);
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  while (`${y}-${String(m).padStart(2, "0")}` <= last.slice(0, 7)) {
    for (const f of fixed) {
      const day = Math.min(f.day_of_month, lastDayOfMonth(y, m));
      const date = `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      if (date < from || date >= to) continue;
      if (date < f.starts_on.slice(0, 8) + "01") continue; // vale a partir do mês em que foi criada
      if (f.ends_on && date > f.ends_on) continue;
      out.push({ id: `${f.id}-${date}`, description: f.description, category: f.category, amount_cents: f.amount_cents, date, fixed: true });
    }
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return out;
}
