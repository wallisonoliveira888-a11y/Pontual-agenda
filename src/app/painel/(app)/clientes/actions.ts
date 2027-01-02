"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/owner";

export type CustomerState = { error?: string; ok?: number } | undefined;

/** Perdoa as faltas até agora: o cliente volta a agendar sem Pix antecipado. */
export async function clearPrepay(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  const id = String(formData.get("id"));
  await supabase.from("customers").update({ prepay_cleared_at: new Date().toISOString() }).eq("id", id).eq("business_id", business.id);
  revalidatePath(`/painel/clientes/${id}`);
}

export async function saveCustomer(_: CustomerState, formData: FormData): Promise<CustomerState> {
  const { supabase, business } = await requireBusiness();
  const id = String(formData.get("id"));
  const name = String(formData.get("name") ?? "").trim();
  const digits = String(formData.get("phone") ?? "").replace(/\D/g, "");
  const birthday = String(formData.get("birthday") ?? "");
  if (!name) return { error: "Informe o nome." };
  if (digits && (digits.length < 10 || digits.length > 13)) return { error: "Telefone inválido. Use DDD + número." };

  const patch: Record<string, string | boolean | null> = {
    name,
    notes: String(formData.get("notes") ?? "").trim() || null,
    birthday: /^\d{4}-\d{2}-\d{2}$/.test(birthday) ? birthday : null,
  };
  if (digits) patch.phone = digits;
  if (formData.get("has_no_reminders")) patch.no_reminders = formData.get("no_reminders") === "on";
  const { error } = await supabase.from("customers").update(patch).eq("id", id).eq("business_id", business.id);
  if (error) {
    if (error.code === "23505") return { error: "Já existe outro cliente com esse telefone." };
    return { error: "Não foi possível salvar." };
  }
  revalidatePath(`/painel/clientes/${id}`);
  revalidatePath("/painel/clientes");
  return { ok: Date.now() };
}
