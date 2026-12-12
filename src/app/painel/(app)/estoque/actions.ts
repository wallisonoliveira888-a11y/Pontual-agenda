"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/owner";
import { parseMoney } from "@/lib/format";
import { parseQty, UNITS } from "@/lib/stock";

export type StockState = { error?: string; ok?: number } | undefined;

function refresh() {
  revalidatePath("/painel/estoque");
  revalidatePath("/painel/estoque/ficha");
  revalidatePath("/painel/caixa");
}

async function ownProduct(id: string) {
  const ctx = await requireBusiness();
  const { data } = await ctx.supabase.from("products").select("id, stock_qty").eq("id", id).eq("business_id", ctx.business.id).maybeSingle();
  return { ...ctx, product: data };
}

export async function saveProduct(_: StockState, formData: FormData): Promise<StockState> {
  const { supabase, business } = await requireBusiness();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const unit = String(formData.get("unit") ?? "un");
  const min = parseQty(formData.get("min_qty")) ?? 0;
  if (!name) return { error: "Informe o nome do produto." };
  if (!UNITS.some((u) => u.value === unit)) return { error: "Unidade inválida." };
  if (Number.isNaN(min) || min < 0) return { error: "Confira o estoque mínimo." };

  const payload: Record<string, unknown> = { name, unit, min_qty: min };
  if (formData.get("sales_fields") === "1") {
    const price = parseMoney(formData.get("sale_price"));
    const forSale = formData.get("for_sale") === "on";
    if (Number.isNaN(price)) return { error: "Confira o preço de venda, ex.: 45 ou 45,90." };
    if (forSale && !price) return { error: "Informe o preço de venda." };
    payload.for_sale = forSale;
    payload.sale_price_cents = price;
  }

  if (id) {
    const rawCost = String(formData.get("unit_cost") ?? "").replace(/R\$|\s/g, "").replace(",", ".");
    const unitCost = rawCost ? Number(rawCost) : null;
    if (unitCost !== null && Number.isFinite(unitCost) && unitCost >= 0) payload.unit_cost_cents = Math.round(unitCost * 1000000) / 10000;
    const { error } = await supabase.from("products").update(payload).eq("id", id).eq("business_id", business.id);
    if (error) return { error: "Não foi possível salvar." };
  } else {
    const qty = parseQty(formData.get("qty")) ?? 0;
    const paid = parseMoney(formData.get("paid"));
    if (Number.isNaN(qty) || qty < 0) return { error: "Confira a quantidade." };
    if (Number.isNaN(paid)) return { error: "Confira o valor pago, ex.: 30 ou 30,50." };
    const { data, error } = await supabase.from("products").insert({ ...payload, business_id: business.id }).select("id").single();
    if (error || !data) return { error: "Não foi possível cadastrar." };
    if (qty > 0) {
      await supabase.from("stock_movements").insert({
        business_id: business.id, product_id: data.id, kind: "entrada", qty, cost_cents: paid ?? 0, note: "Estoque inicial",
      });
    }
  }
  refresh();
  return { ok: Date.now() };
}

/** Entrada (compra): soma ao estoque e atualiza o custo médio. */
export async function addEntry(_: StockState, formData: FormData): Promise<StockState> {
  const { supabase, business, product } = await ownProduct(String(formData.get("id")));
  if (!product) return { error: "Produto não encontrado." };
  const qty = parseQty(formData.get("qty"));
  const paid = parseMoney(formData.get("paid"));
  if (qty === null || Number.isNaN(qty) || qty <= 0) return { error: "Informe a quantidade que chegou." };
  if (Number.isNaN(paid)) return { error: "Confira o valor pago." };
  const { error } = await supabase.from("stock_movements").insert({
    business_id: business.id, product_id: product.id, kind: "entrada", qty, cost_cents: paid ?? 0,
  });
  if (error) return { error: "Não foi possível salvar." };
  refresh();
  return { ok: Date.now() };
}

/** Ajuste: o dono contou e informa quanto tem de verdade. */
export async function adjustStock(_: StockState, formData: FormData): Promise<StockState> {
  const { supabase, business, product } = await ownProduct(String(formData.get("id")));
  if (!product) return { error: "Produto não encontrado." };
  const counted = parseQty(formData.get("counted"));
  if (counted === null || Number.isNaN(counted) || counted < 0) return { error: "Informe quanto tem agora." };
  const diff = Math.round((counted - Number(product.stock_qty)) * 100) / 100;
  if (diff !== 0) {
    const { error } = await supabase.from("stock_movements").insert({
      business_id: business.id, product_id: product.id, kind: "ajuste", qty: diff, note: String(formData.get("note") ?? "").trim().slice(0, 120) || null,
    });
    if (error) return { error: "Não foi possível salvar." };
  }
  refresh();
  return { ok: Date.now() };
}

export async function toggleProduct(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  await supabase.from("products").update({ active: formData.get("active") === "1" })
    .eq("id", String(formData.get("id"))).eq("business_id", business.id);
  refresh();
}

/** Ficha de consumo: quanto de um material um serviço usa (0 remove). */
export async function setMaterial(_: StockState, formData: FormData): Promise<StockState> {
  const { supabase, business } = await requireBusiness();
  const serviceId = String(formData.get("service_id"));
  const productId = String(formData.get("product_id"));
  const qty = formData.get("remove") === "1" ? 0 : parseQty(formData.get("qty"));
  if (!productId) return { error: "Escolha o material." };
  if (qty === null || Number.isNaN(qty) || qty < 0) return { error: "Informe a quantidade, ex.: 10 ou 2,5." };
  const [{ data: svc }, { data: prod }] = await Promise.all([
    supabase.from("services").select("id").eq("id", serviceId).eq("business_id", business.id).maybeSingle(),
    supabase.from("products").select("id").eq("id", productId).eq("business_id", business.id).maybeSingle(),
  ]);
  if (!svc || !prod) return { error: "Serviço ou material não encontrado." };
  const { error } = qty === 0
    ? await supabase.from("service_materials").delete().eq("service_id", serviceId).eq("product_id", productId)
    : await supabase.from("service_materials").upsert({ service_id: serviceId, product_id: productId, qty });
  if (error) return { error: "Não foi possível salvar." };
  refresh();
  return { ok: Date.now() };
}
