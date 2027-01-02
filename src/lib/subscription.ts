import type { SupabaseClient } from "@supabase/supabase-js";
import { ALL_MODULES, GRACE_DAYS, TRIAL_MAX_PROFESSIONALS, getPlan, type ModuleId } from "@/lib/plans";
import type { Business } from "@/lib/types";

export type Subscription = {
  business_id: string;
  plan: string | null;
  period: string | null;
  trial_ends_at: string;
  paid_until: string | null;
  courtesy: boolean;
  mp_preapproval_id: string | null;
  mp_preapproval_status: string | null;
  pending_ref: string | null;
  synced_at: string | null;
};

export type AccessState = "courtesy" | "active" | "trial" | "grace" | "blocked";

export type Access = {
  state: AccessState;
  /** Até quando está liberado (fim do teste, do pago ou da tolerância) */
  until: Date | null;
  daysLeft: number;
};

const DAY = 86400000;

export function accessOf(sub: Subscription | null, now = new Date()): Access {
  // Sem linha de assinatura (ex.: banco ainda não atualizado): não bloqueia ninguém.
  if (!sub) return { state: "courtesy", until: null, daysLeft: 0 };
  if (sub.courtesy) return { state: "courtesy", until: null, daysLeft: 0 };
  const paid = sub.paid_until ? new Date(sub.paid_until) : null;
  const trial = new Date(sub.trial_ends_at);
  const days = (d: Date) => Math.max(0, Math.ceil((d.getTime() - now.getTime()) / DAY));
  if (paid && paid > now) return { state: "active", until: paid, daysLeft: days(paid) };
  if (trial > now) return { state: "trial", until: trial, daysLeft: days(trial) };
  if (paid) {
    const graceEnd = new Date(paid.getTime() + GRACE_DAYS * DAY);
    if (graceEnd > now) return { state: "grace", until: graceEnd, daysLeft: days(graceEnd) };
  }
  return { state: "blocked", until: null, daysLeft: 0 };
}

export async function loadSubscription(supabase: SupabaseClient, businessId: string): Promise<Subscription | null> {
  const { data, error } = await supabase.from("subscriptions").select("*").eq("business_id", businessId).maybeSingle<Subscription>();
  if (error) return null; // tabela ainda não criada: segue liberado
  return data;
}

/** Quantos profissionais ativos o estabelecimento pode ter agora (null = sem limite). */
export function professionalLimit(sub: Subscription | null, access: Access): number | null {
  if (access.state === "courtesy") return null;
  if (access.state === "trial" && !sub?.plan) return TRIAL_MAX_PROFESSIONALS;
  const plan = getPlan(sub?.plan);
  return plan ? plan.maxProfessionals : TRIAL_MAX_PROFESSIONALS;
}

/** Funções extras que o plano atual libera. Teste grátis e cortesia: todas. */
export function allowedModules(sub: Subscription | null, access: Access): Set<ModuleId> {
  if (access.state === "courtesy" || access.state === "trial") return new Set(ALL_MODULES);
  const plan = getPlan(sub?.plan);
  return new Set(plan ? plan.modules : ALL_MODULES);
}

const MODULE_COLUMN: Partial<Record<ModuleId, keyof Business>> = {
  reviews: "reviews_enabled",
  commissions: "commissions_enabled",
  sales: "sales_enabled",
  stock: "stock_enabled",
  packages: "packages_enabled",
  loyalty: "loyalty_enabled",
  gallery: "gallery_enabled",
  reminders: "reminder_enabled",
};

/**
 * Desliga (só na tela) as funções que o plano não inclui. Nada é apagado no banco:
 * se a pessoa voltar para um plano maior, tudo volta como estava.
 */
export function applyPlan<B extends Business>(business: B, allowed: Set<ModuleId>): B {
  const out = { ...business } as Record<string, unknown>;
  for (const [module, column] of Object.entries(MODULE_COLUMN)) {
    if (!allowed.has(module as ModuleId) && out[column] !== undefined) out[column] = false;
  }
  if (!allowed.has("reminders") && out.return_enabled !== undefined) out.return_enabled = false;
  if (!allowed.has("finance")) {
    out.cash_closing_enabled = false;
    out.expenses_enabled = false;
    out.pending_days_mode = "off";
  }
  return out as B;
}

/** Funções que existem no banco mas estão fora do plano (para mostrar o cadeado em Ajustes). */
export function lockedModules(business: Business, allowed: Set<ModuleId>): ModuleId[] {
  return ALL_MODULES.filter((m) => {
    if (allowed.has(m)) return false;
    const column = MODULE_COLUMN[m];
    return column ? business[column] !== undefined : true;
  });
}
