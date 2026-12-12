"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/owner";
import { parseMoney } from "@/lib/format";
import { isPaymentMethod } from "@/lib/cash";
import { addDays, dateKey } from "@/lib/time";

export type PkgState = { error?: string; ok?: number } | undefined;

function refresh(customerId?: string) {
  revalidatePath("/painel/pacotes");
  revalidatePath("/painel/caixa");
  revalidatePath("/painel");
  if (customerId) revalidatePath(`/painel/clientes/${customerId}`);
}

/** Fim da validade: plano = 1 mês (12/01 a 11/02); pacote = N dias. */
function endsOn(kind: string, start: string, validDays: number) {
  if (kind === "plano") {
    const [y, m, d] = start.split("-").map(Number);
    const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); // último dia do mês seguinte
    const next = new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10);
    return addDays(next, -1);
  }
  return addDays(start, validDays - 1);
}

export async function saveTemplate(_: PkgState, formData: FormData): Promise<PkgState> {
  const { supabase, business } = await requireBusiness();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const kind = formData.get("kind") === "plano" ? "plano" : "pacote";
  const serviceIds = formData.getAll("service_ids").map(String);
  const usesRaw = String(formData.get("uses") ?? "").trim();
  const uses = usesRaw ? Number.parseInt(usesRaw, 10) : null;
  const validDays = kind === "plano" ? 30 : Number.parseInt(String(formData.get("valid_days") ?? "30"), 10);
  const price = parseMoney(formData.get("price"));
  if (!name) return { error: "Dê um nome, ex.: 4 cortes ou Plano Barba Mensal." };
  if (!serviceIds.length) return { error: "Marque pelo menos um serviço." };
  if (uses !== null && (!Number.isInteger(uses) || uses < 1 || uses > 100)) return { error: "Quantidade de atendimentos inválida." };
  if (kind === "pacote" && uses === null) return { error: "Informe quantos atendimentos o pacote tem." };
  if (!Number.isInteger(validDays) || validDays < 1 || validDays > 730) return { error: "Validade inválida." };
  if (price === null || Number.isNaN(price)) return { error: "Informe o preço, ex.: 120 ou 99,90." };
  const { data: own } = await supabase.from("services").select("id").eq("business_id", business.id).in("id", serviceIds);
  const payload = {
    name, kind, uses, valid_days: validDays, price_cents: price,
    service_ids: (own ?? []).map((s) => s.id),
  };
  const { error } = id
    ? await supabase.from("package_templates").update(payload).eq("id", id).eq("business_id", business.id)
    : await supabase.from("package_templates").insert({ ...payload, business_id: business.id });
  if (error) return { error: "Não foi possível salvar." };
  refresh();
  return { ok: Date.now() };
}

export async function toggleTemplate(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  await supabase.from("package_templates").update({ active: formData.get("active") === "1" })
    .eq("id", String(formData.get("id"))).eq("business_id", business.id);
  refresh();
}

export async function sellPackage(_: PkgState, formData: FormData): Promise<PkgState> {
  const { supabase, business } = await requireBusiness();
  const customerId = String(formData.get("customer_id"));
  const method = formData.get("payment_method");
  const today = dateKey(new Date(), business.timezone);
  const start = String(formData.get("starts_on") ?? "") || today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return { error: "Data inválida." };
  if (!isPaymentMethod(method)) return { error: "Escolha a forma de pagamento." };
  const [{ data: tpl }, { data: customer }] = await Promise.all([
    supabase.from("package_templates").select("*").eq("id", String(formData.get("template_id"))).eq("business_id", business.id).maybeSingle(),
    supabase.from("customers").select("id").eq("id", customerId).eq("business_id", business.id).maybeSingle(),
  ]);
  if (!tpl) return { error: "Escolha o pacote ou plano." };
  if (!customer) return { error: "Cliente não encontrado." };
  const price = parseMoney(formData.get("price"));
  if (Number.isNaN(price)) return { error: "Confira o valor cobrado." };
  const { error } = await supabase.from("customer_packages").insert({
    business_id: business.id, customer_id: customerId, template_id: tpl.id, name: tpl.name, kind: tpl.kind,
    service_ids: tpl.service_ids, uses_total: tpl.uses, price_cents: price ?? tpl.price_cents, payment_method: method,
    starts_on: start, ends_on: endsOn(tpl.kind, start, tpl.valid_days),
  });
  if (error) return { error: "Não foi possível registrar a venda." };
  refresh(customerId);
  return { ok: Date.now() };
}

/** Renova o plano mensal: novo mês começando no dia seguinte ao fim do atual (ou hoje, se já venceu). */
export async function renewPlan(_: PkgState, formData: FormData): Promise<PkgState> {
  const { supabase, business } = await requireBusiness();
  const method = formData.get("payment_method");
  if (!isPaymentMethod(method)) return { error: "Escolha a forma de pagamento." };
  const { data: cp } = await supabase.from("customer_packages").select("*")
    .eq("id", String(formData.get("id"))).eq("business_id", business.id).maybeSingle();
  if (!cp) return { error: "Plano não encontrado." };
  const today = dateKey(new Date(), business.timezone);
  const next = addDays(cp.ends_on, 1);
  const start = next < today ? today : next;
  const { error } = await supabase.from("customer_packages").insert({
    business_id: business.id, customer_id: cp.customer_id, template_id: cp.template_id, name: cp.name, kind: cp.kind,
    service_ids: cp.service_ids, uses_total: cp.uses_total, price_cents: cp.price_cents, payment_method: method,
    starts_on: start, ends_on: endsOn(cp.kind, start, 30),
  });
  if (error) return { error: "Não foi possível renovar." };
  refresh(cp.customer_id);
  return { ok: Date.now() };
}

export async function cancelPackage(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  const { data } = await supabase.from("customer_packages").update({ cancelled_at: new Date().toISOString() })
    .eq("id", String(formData.get("id"))).eq("business_id", business.id).select("customer_id").maybeSingle();
  refresh(data?.customer_id);
}
