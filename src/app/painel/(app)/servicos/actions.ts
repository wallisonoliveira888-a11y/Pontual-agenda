"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/owner";
import { parseMoney } from "@/lib/format";

export type ActionState = { error?: string; ok?: number } | undefined;

function readService(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const duration = Number(formData.get("duration_min"));
  const price = parseMoney(formData.get("price"));
  if (!name) return { error: "Informe o nome." } as const;
  if (!Number.isInteger(duration) || duration < 5 || duration > 600) return { error: "Tempo inválido." } as const;
  if (Number.isNaN(price)) return { error: "Preço inválido. Use só números, ex.: 35 ou 35,50." } as const;
  return { name, duration_min: duration, price_cents: price, active: formData.get("active") === "on" } as const;
}

export async function saveService(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, business } = await requireBusiness();
  const data = readService(formData);
  if ("error" in data) return { error: data.error };
  const id = String(formData.get("id") ?? "");
  if (id) {
    const { error } = await supabase.from("services").update(data).eq("id", id).eq("business_id", business.id);
    if (error) return { error: error.message };
  } else {
    const { count } = await supabase.from("services").select("id", { count: "exact", head: true }).eq("business_id", business.id);
    const { error } = await supabase.from("services").insert({ ...data, active: true, business_id: business.id, sort: (count ?? 0) + 1 });
    if (error) return { error: error.message };
  }
  revalidatePath("/painel/servicos");
  return { ok: Date.now() };
}

export async function deleteService(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  await supabase.from("services").delete().eq("id", String(formData.get("id"))).eq("business_id", business.id);
  revalidatePath("/painel/servicos");
}

export async function saveCombo(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, business } = await requireBusiness();
  const serviceIds = formData.getAll("service_ids").map(String);
  if (serviceIds.length < 2) return { error: "Escolha pelo menos 2 serviços para a combinação." };
  const duration = Number(formData.get("duration_min"));
  const price = parseMoney(formData.get("price"));
  if (!Number.isInteger(duration) || duration < 5) return { error: "Tempo inválido." };
  if (Number.isNaN(price)) return { error: "Preço inválido." };

  const { data: services } = await supabase
    .from("services").select("id, name, sort").eq("business_id", business.id).in("id", serviceIds).order("sort");
  if (!services || services.length !== serviceIds.length) return { error: "Serviço não encontrado." };
  const name = services.map((s) => s.name).join(" + ");

  const id = String(formData.get("id") ?? "");
  let comboId = id;
  if (id) {
    const { error } = await supabase.from("combos")
      .update({ name, duration_min: duration, price_cents: price, active: formData.get("active") === "on" })
      .eq("id", id).eq("business_id", business.id);
    if (error) return { error: error.message };
    await supabase.from("combo_services").delete().eq("combo_id", id);
  } else {
    const { data, error } = await supabase.from("combos")
      .insert({ business_id: business.id, name, duration_min: duration, price_cents: price }).select("id").single();
    if (error) return { error: error.message };
    comboId = data.id;
  }
  const { error } = await supabase.from("combo_services").insert(serviceIds.map((service_id) => ({ combo_id: comboId, service_id })));
  if (error) return { error: error.message };
  revalidatePath("/painel/servicos");
  return { ok: Date.now() };
}

export async function deleteCombo(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  await supabase.from("combos").delete().eq("id", String(formData.get("id"))).eq("business_id", business.id);
  revalidatePath("/painel/servicos");
}
