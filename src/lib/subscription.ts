import type { SupabaseClient } from "@supabase/supabase-js";
import { GRACE_DAYS, TRIAL_MAX_PROFESSIONALS, getPlan } from "@/lib/plans";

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
