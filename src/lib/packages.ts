import type { SupabaseClient } from "@supabase/supabase-js";

export type ActivePackage = {
  id: string; customer_id: string; name: string; kind: "pacote" | "plano"; service_ids: string[];
  uses_total: number | null; used: number; remaining: number | null; starts_on: string; ends_on: string;
};

/** Pacotes/planos válidos (com atendimentos sobrando) por cliente. */
export async function activePackagesFor(supabase: SupabaseClient, enabled: boolean | undefined, customerIds: (string | null)[]) {
  const ids = [...new Set(customerIds.filter((x): x is string => !!x))];
  const map = new Map<string, ActivePackage[]>();
  if (!enabled || !ids.length) return map;
  const { data } = await supabase.rpc("active_packages", { p_customer_ids: ids });
  for (const p of (data ?? []) as ActivePackage[]) {
    if (p.remaining !== null && p.remaining <= 0) continue;
    map.set(p.customer_id, [...(map.get(p.customer_id) ?? []), p]);
  }
  return map;
}

export function remainingLabel(p: Pick<ActivePackage, "remaining">) {
  return p.remaining === null ? "à vontade" : `resta${p.remaining === 1 ? "" : "m"} ${p.remaining}`;
}

export function kindLabel(k: string) {
  return k === "plano" ? "Plano mensal" : "Pacote";
}
