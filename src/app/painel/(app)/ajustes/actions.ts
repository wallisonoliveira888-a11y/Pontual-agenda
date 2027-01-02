"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/owner";
import { CONFIRM_TEXT_MAX, DEFAULT_CONFIRM_TEXT, DEFAULT_REMINDER_TEXT, DEFAULT_RETURN_TEXT } from "@/lib/messages";
import { parseMoney } from "@/lib/format";
import { PIX_KEY_TYPES, normalizePixKey, type PixKeyType } from "@/lib/pix";
import { isSegmentId } from "@/lib/segments";

export type ActionState = { error?: string; ok?: number } | undefined;

const int = (v: FormDataEntryValue | null) => Number.parseInt(String(v ?? ""), 10);

export async function saveSettings(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, business, modules: modules_ } = await requireBusiness();
  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 2) return { error: "Informe o nome do estabelecimento." };
  const mode = String(formData.get("booking_mode"));
  if (!["auto", "approval", "off"].includes(mode)) return { error: "Modo inválido." };

  const type = String(formData.get("business_type") ?? "");
  const payload = {
    name,
    business_type: isSegmentId(type) ? type : business.business_type,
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
  };
  // Caixa, finalizar o dia e despesas: só grava se o plano inclui (senão guarda como estava)
  const finance: Record<string, unknown> = modules_.has("finance")
    ? {
        cash_closing_enabled: formData.get("cash_closing_enabled") === "on",
        expenses_enabled: formData.get("expenses_enabled") === "on",
        pending_days_mode: ["off", "warn", "lock"].includes(String(formData.get("pending_days_mode")))
          ? String(formData.get("pending_days_mode"))
          : "warn",
      }
    : {};
  // Confirmação pelo WhatsApp: só grava se o banco já tem essas colunas (migração 007)
  const confirm: Record<string, unknown> = {};
  if (business.whatsapp_confirm_enabled !== undefined) {
    const text = String(formData.get("whatsapp_confirm_text") ?? "").replace(/\r\n/g, "\n").trim().slice(0, CONFIRM_TEXT_MAX);
    confirm.whatsapp_confirm_enabled = formData.get("whatsapp_confirm_enabled") === "on";
    // Texto padrão fica guardado como "vazio", assim melhorias no padrão chegam para todo mundo
    confirm.whatsapp_confirm_text = !text || text === DEFAULT_CONFIRM_TEXT ? null : text;
  }
  // Lembretes pelo WhatsApp (migração 017). Desligado: guarda os tempos e textos como estavam
  const reminders: Record<string, unknown> = {};
  if (business.reminder_enabled !== undefined && modules_.has("reminders")) {
    const message = (field: string, standard: string) => {
      const text = String(formData.get(field) ?? "").replace(/\r\n/g, "\n").trim().slice(0, CONFIRM_TEXT_MAX);
      return !text || text === standard ? null : text;
    };
    reminders.reminder_enabled = formData.get("reminder_enabled") === "on";
    if (reminders.reminder_enabled) {
      const minutes = [...new Set(formData.getAll("reminder_minutes").filter(Boolean).map(int))];
      if (!minutes.length || minutes.some((m) => !(m >= 15 && m <= 2880))) return { error: "Escolha quando lembrar o cliente." };
      reminders.reminder_minutes = minutes;
      reminders.reminder_text = message("reminder_text", DEFAULT_REMINDER_TEXT);
    }
    reminders.return_enabled = formData.get("return_enabled") === "on";
    if (reminders.return_enabled) {
      const days = int(formData.get("return_days"));
      if (!(days >= 5 && days <= 365)) return { error: "Escolha depois de quantos dias chamar o cliente." };
      reminders.return_days = days;
      reminders.return_text = message("return_text", DEFAULT_RETURN_TEXT);
    }
  }
  // Módulos opcionais: só grava se o banco já tem a coluna (migração rodada)
  const modules: Record<string, unknown> = {};
  if (business.commissions_enabled !== undefined && modules_.has("commissions")) modules.commissions_enabled = formData.get("commissions_enabled") === "on";
  if (business.stock_enabled !== undefined && modules_.has("stock")) modules.stock_enabled = formData.get("stock_enabled") === "on";
  if (business.packages_enabled !== undefined && modules_.has("packages")) modules.packages_enabled = formData.get("packages_enabled") === "on";
  if (business.sales_enabled !== undefined && modules_.has("sales")) modules.sales_enabled = formData.get("sales_enabled") === "on";
  if (business.gallery_enabled !== undefined && modules_.has("gallery")) modules.gallery_enabled = formData.get("gallery_enabled") === "on";
  if (business.loyalty_enabled !== undefined && modules_.has("loyalty")) {
    const on = formData.get("loyalty_enabled") === "on";
    const goal = int(formData.get("loyalty_goal"));
    const reward = String(formData.get("loyalty_reward") ?? "").trim().slice(0, 80);
    const min = parseMoney(formData.get("loyalty_min"));
    if (on && !reward) return { error: "Escreva o prêmio da fidelidade." };
    if (!Number.isInteger(goal) || goal < 2 || goal > 50) return { error: "Escolha quantos selos para ganhar." };
    if (Number.isNaN(min)) return { error: "Confira o valor mínimo da fidelidade." };
    modules.loyalty_enabled = on;
    modules.loyalty_goal = goal;
    if (reward) modules.loyalty_reward = reward;
    modules.loyalty_min_cents = min ?? 0;
    if (on && !business.loyalty_since) modules.loyalty_since = new Date().toISOString();
  }
  if (business.reviews_enabled !== undefined && modules_.has("reviews")) {
    const url = String(formData.get("google_review_url") ?? "").trim();
    if (url && !/^https:\/\/\S+$/.test(url)) return { error: "O link do Google precisa começar com https://" };
    modules.reviews_enabled = formData.get("reviews_enabled") === "on";
    modules.reviews_public = formData.get("reviews_public") === "on";
    modules.google_review_url = url.slice(0, 300) || null;
  }
  if (business.home_service_mode !== undefined) {
    const home = String(formData.get("home_service_mode"));
    if (!["off", "only", "both"].includes(home)) return { error: "Escolha como funciona o atendimento a domicílio." };
    modules.home_service_mode = home;
  }
  const { error } = await supabase.from("businesses").update({ ...payload, ...finance, ...confirm, ...reminders, ...modules }).eq("id", business.id);
  if (error) return { error: "Não foi possível salvar. Confira os valores." };
  revalidatePath("/painel", "layout");
  return { ok: Date.now() };
}

/** Pix antecipado para quem faltou: liga/desliga e regras do dono. */
export async function savePrepay(formData: FormData): Promise<ActionState> {
  const { supabase, business } = await requireBusiness();
  if (business.prepay_enabled === undefined) return { error: "Falta rodar a atualização do banco (019) no Supabase." };
  const fail = { error: "Não foi possível salvar. Tente de novo." };
  if (formData.get("prepay_enabled") !== "on") {
    const { error } = await supabase.from("businesses").update({ prepay_enabled: false }).eq("id", business.id);
    if (error) return fail;
    revalidatePath("/painel", "layout");
    return { ok: Date.now() };
  }

  const keyType = String(formData.get("key_type")) as PixKeyType;
  const type = PIX_KEY_TYPES.find((t) => t.value === keyType);
  if (!type) return { error: "Escolha o tipo da chave Pix." };
  const key = normalizePixKey(keyType, String(formData.get("pix_key") ?? ""));
  if (!key) return { error: `Confira a chave Pix: não parece ${type.label.toLowerCase()} válido(a).` };
  const holder = String(formData.get("holder_name") ?? "").trim().slice(0, 60);
  if (holder.length < 2) return { error: "Escreva o nome de quem recebe o Pix, como aparece no banco." };
  const faults = int(formData.get("fault_limit"));
  if (!(faults >= 1 && faults <= 20)) return { error: "Escolha a partir de quantas faltas pedir o Pix." };
  const hold = int(formData.get("hold_minutes"));
  if (!(hold >= 5 && hold <= 1440)) return { error: "Escolha por quanto tempo guardar o horário." };

  const charge = String(formData.get("charge"));
  const rule: Record<string, unknown> = {
    business_id: business.id, key_type: keyType, pix_key: key, holder_name: holder, fault_limit: faults, hold_minutes: hold,
    reset_after_visit: formData.get("reset_after_visit") === "on",
    note: String(formData.get("note") ?? "").trim().slice(0, 200) || null,
    updated_at: new Date().toISOString(),
  };
  if (charge === "50" || charge === "100") {
    rule.charge_mode = "percent";
    rule.percent = Number(charge);
  } else {
    const cents = parseMoney(formData.get("amount"));
    if (cents === null || Number.isNaN(cents) || cents < 100 || cents > 1000000) return { error: "Informe o valor do Pix (a partir de R$ 1,00)." };
    rule.charge_mode = "fixed";
    rule.amount_cents = cents;
  }
  const { error: ruleError } = await supabase.from("prepay_rules").upsert(rule);
  if (ruleError) return fail;
  const { error } = await supabase.from("businesses").update({ prepay_enabled: true }).eq("id", business.id);
  if (error) return fail;
  revalidatePath("/painel", "layout");
  return { ok: Date.now() };
}
