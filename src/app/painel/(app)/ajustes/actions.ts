"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/owner";

export type ActionState = { error?: string; ok?: number } | undefined;

const int = (v: FormDataEntryValue | null) => Number.parseInt(String(v ?? ""), 10);

export async function saveSettings(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, business } = await requireBusiness();
  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 2) return { error: "Informe o nome do estabelecimento." };
  const mode = String(formData.get("booking_mode"));
  if (!["auto", "approval", "off"].includes(mode)) return { error: "Modo inválido." };

  const payload = {
    name,
    phone: String(formData.get("phone") ?? "").replace(/\D/g, "") || null,
    address: String(formData.get("address") ?? "").trim() || null,
    about: String(formData.get("about") ?? "").trim() || null,
    booking_mode: mode,
    allow_choose_professional: formData.get("allow_choose_professional") === "on",
    min_advance_minutes: int(formData.get("min_advance_minutes")),
    max_advance_days: int(formData.get("max_advance_days")),
    buffer_minutes: int(formData.get("buffer_minutes")),
    slot_step_minutes: int(formData.get("slot_step_minutes")),
    ask_payment: formData.get("ask_payment") === "on",
    cash_closing_enabled: formData.get("cash_closing_enabled") === "on",
    expenses_enabled: formData.get("expenses_enabled") === "on",
    pending_days_mode: ["off", "warn", "lock"].includes(String(formData.get("pending_days_mode")))
      ? String(formData.get("pending_days_mode"))
      : "warn",
  };
  const { error } = await supabase.from("businesses").update(payload).eq("id", business.id);
  if (error) return { error: "Não foi possível salvar. Confira os valores." };
  revalidatePath("/painel", "layout");
  return { ok: Date.now() };
}
