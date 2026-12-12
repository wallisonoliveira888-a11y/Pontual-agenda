"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/owner";
import { parseMoney } from "@/lib/format";
import { addDays, localToDate } from "@/lib/time";
import { revenueOf } from "@/lib/cash";

export type CloseState = { error?: string } | undefined;

export async function closeCash(_: CloseState, formData: FormData): Promise<CloseState> {
  const { supabase, business, modules } = await requireBusiness();
  if (!modules.has("finance")) return { error: "O fechamento de caixa faz parte do plano Profissional." };
  const day = String(formData.get("day") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { error: "Dia inválido." };
  const opening = parseMoney(formData.get("opening")) ?? 0;
  const counted = parseMoney(formData.get("counted"));
  if (Number.isNaN(opening) || Number.isNaN(counted)) return { error: "Valor inválido. Use números, ex.: 150 ou 150,50." };

  const { data: done } = await supabase
    .from("appointments").select("price_cents, paid_cents, payment_method")
    .eq("business_id", business.id).eq("status", "done")
    .gte("starts_at", localToDate(day, "00:00", business.timezone).toISOString())
    .lt("starts_at", localToDate(addDays(day, 1), "00:00", business.timezone).toISOString());
  const { data: pkgSales } = business.packages_enabled
    ? await supabase.from("customer_packages").select("price_cents, payment_method").eq("business_id", business.id)
        .gte("created_at", localToDate(day, "00:00", business.timezone).toISOString())
        .lt("created_at", localToDate(addDays(day, 1), "00:00", business.timezone).toISOString())
    : { data: [] as { price_cents: number; payment_method: string | null }[] };
  const total = (done ?? []).reduce((t, a) => t + revenueOf(a), 0) + (pkgSales ?? []).reduce((t, s) => t + s.price_cents, 0);
  const cash = (done ?? []).filter((a) => a.payment_method === "dinheiro").reduce((t, a) => t + revenueOf(a), 0)
    + (pkgSales ?? []).filter((s) => s.payment_method === "dinheiro").reduce((t, s) => t + s.price_cents, 0);

  const { error } = await supabase.from("cash_closings").upsert(
    {
      business_id: business.id, day, opening_cents: opening, counted_cents: counted,
      expected_cash_cents: opening + cash, total_cents: total,
      notes: String(formData.get("notes") ?? "").trim() || null, closed_at: new Date().toISOString(),
    },
    { onConflict: "business_id,day" },
  );
  if (error) return { error: "Não foi possível fechar o caixa." };
  revalidatePath("/painel/caixa");
  return undefined;
}

export async function reopenCash(formData: FormData) {
  const { supabase, business, modules } = await requireBusiness();
  if (!modules.has("finance")) return;
  await supabase.from("cash_closings").delete().eq("business_id", business.id).eq("day", String(formData.get("day")));
  revalidatePath("/painel/caixa");
}
