"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/owner";
import { parseMoney } from "@/lib/format";
import { normalizeName } from "@/lib/serviceImport";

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

type ImportItem = { name: string; duration_min: number; price_cents: number | null };

/** Importa uma lista de serviços. Os que já existem (mesmo nome) têm tempo e preço atualizados. */
export async function importServices(
  items: ImportItem[],
  opts: { deactivateOthers: boolean },
): Promise<{ error?: string; created?: number; updated?: number; deactivated?: number }> {
  const { supabase, business } = await requireBusiness();
  const clean: ImportItem[] = [];
  for (const it of items.slice(0, 300)) {
    const name = String(it.name ?? "").trim().slice(0, 60);
    const duration = Math.round(Number(it.duration_min));
    const price = it.price_cents === null || it.price_cents === undefined ? null : Math.round(Number(it.price_cents));
    if (!name) continue;
    if (!Number.isInteger(duration) || duration < 5 || duration > 600) return { error: `Tempo inválido em "${name}".` };
    if (price !== null && (!Number.isFinite(price) || price < 0)) return { error: `Preço inválido em "${name}".` };
    clean.push({ name, duration_min: duration, price_cents: price });
  }
  if (clean.length === 0) return { error: "Nenhum serviço para importar." };

  const { data: existing, error: readError } = await supabase
    .from("services").select("id, name, sort").eq("business_id", business.id);
  if (readError) return { error: readError.message };
  const byName = new Map((existing ?? []).map((s) => [normalizeName(s.name), s]));
  let sort = Math.max(0, ...(existing ?? []).map((s) => s.sort ?? 0));

  const toInsert: (ImportItem & { business_id: string; active: boolean; sort: number })[] = [];
  const keep = new Set<string>();
  let updated = 0;
  for (const it of clean) {
    const found = byName.get(normalizeName(it.name));
    if (found) {
      keep.add(found.id);
      const { error } = await supabase.from("services")
        .update({ duration_min: it.duration_min, price_cents: it.price_cents, active: true })
        .eq("id", found.id).eq("business_id", business.id);
      if (error) return { error: error.message };
      updated++;
    } else {
      toInsert.push({ ...it, business_id: business.id, active: true, sort: ++sort });
    }
  }
  if (toInsert.length) {
    const { error } = await supabase.from("services").insert(toInsert);
    if (error) return { error: error.message };
  }

  let deactivated = 0;
  if (opts.deactivateOthers) {
    const others = (existing ?? []).filter((s) => !keep.has(s.id)).map((s) => s.id);
    if (others.length) {
      const { error } = await supabase.from("services").update({ active: false })
        .eq("business_id", business.id).in("id", others);
      if (error) return { error: error.message };
      deactivated = others.length;
    }
  }

  revalidatePath("/painel/servicos");
  return { created: toInsert.length, updated, deactivated };
}
