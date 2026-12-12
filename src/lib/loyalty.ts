import type { SupabaseClient } from "@supabase/supabase-js";

export type LoyaltyStatus = { customer_id: string; visits: number; redeemed: number; stamps: number };
export type PublicLoyalty = { stamps: number; goal: number; reward: string };

/** Selos de vários clientes de uma vez (vazio se o programa estiver desligado). */
export async function loyaltyFor(supabase: SupabaseClient, enabled: boolean | undefined, customerIds: (string | null)[]) {
  const ids = [...new Set(customerIds.filter((x): x is string => !!x))];
  const map = new Map<string, LoyaltyStatus>();
  if (!enabled || !ids.length) return map;
  const { data } = await supabase.rpc("loyalty_status", { p_customer_ids: ids });
  for (const s of (data ?? []) as LoyaltyStatus[]) map.set(s.customer_id, s);
  return map;
}

/** Bolinhas do cartão: ●●●○○○ */
export function stampDots(stamps: number, goal: number) {
  const filled = Math.min(stamps, goal);
  return "●".repeat(filled) + "○".repeat(Math.max(goal - filled, 0));
}
