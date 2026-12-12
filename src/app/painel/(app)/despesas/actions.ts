"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/owner";
import { parseMoney } from "@/lib/format";
import { EXPENSE_CATEGORIES } from "@/lib/expenses";
import { dateKey } from "@/lib/time";

export type ExpenseState = { error?: string; ok?: number } | undefined;

function readCommon(formData: FormData) {
  const description = String(formData.get("description") ?? "").trim();
  const category = String(formData.get("category") ?? "outros");
  const amount = parseMoney(formData.get("amount"));
  if (!description) return { error: "Informe o que foi a despesa." } as const;
  if (amount === null || Number.isNaN(amount) || amount <= 0) return { error: "Informe o valor, ex.: 150 ou 150,50." } as const;
  return {
    description: description.slice(0, 80),
    category: EXPENSE_CATEGORIES.some((c) => c.value === category) ? category : "outros",
    amount_cents: amount,
  } as const;
}

function refresh() {
  revalidatePath("/painel/despesas");
  revalidatePath("/painel/caixa");
}

export async function addExpense(_: ExpenseState, formData: FormData): Promise<ExpenseState> {
  const { supabase, business, modules } = await requireBusiness();
  if (!modules.has("finance")) return { error: "Despesas fazem parte do plano Profissional." };
  const common = readCommon(formData);
  if ("error" in common) return { error: common.error };
  const fixed = formData.get("fixed") === "on";
  const date = String(formData.get("date") ?? "");
  if (fixed) {
    const day = Number(formData.get("day_of_month"));
    if (!Number.isInteger(day) || day < 1 || day > 31) return { error: "Escolha o dia do mês (1 a 31)." };
    const { error } = await supabase.from("fixed_expenses").insert({
      ...common, business_id: business.id, day_of_month: day, starts_on: dateKey(new Date(), business.timezone),
    });
    if (error) return { error: "Não foi possível salvar." };
  } else {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Escolha a data." };
    const { error } = await supabase.from("expenses").insert({ ...common, business_id: business.id, date });
    if (error) return { error: "Não foi possível salvar." };
  }
  refresh();
  return { ok: Date.now() };
}

export async function deleteExpense(formData: FormData) {
  const { supabase, business, modules } = await requireBusiness();
  if (!modules.has("finance")) return;
  await supabase.from("expenses").delete().eq("id", String(formData.get("id"))).eq("business_id", business.id);
  refresh();
}

/** Encerra uma despesa fixa: para de contar a partir de hoje (os meses anteriores continuam no histórico). */
export async function endFixedExpense(formData: FormData) {
  const { supabase, business, modules } = await requireBusiness();
  if (!modules.has("finance")) return;
  await supabase
    .from("fixed_expenses")
    .update({ ends_on: dateKey(new Date(), business.timezone) })
    .eq("id", String(formData.get("id")))
    .eq("business_id", business.id);
  refresh();
}
