import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { accessOf, allowedModules, loadSubscription } from "@/lib/subscription";
import type { ModuleId } from "@/lib/plans";

/** O estabelecimento está com a assinatura em dia (ou em teste)? Usado no link do cliente. */
export async function businessIsActive(supabase: SupabaseClient, businessId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("business_is_active", { p_business_id: businessId });
  if (error) return true; // banco ainda não atualizado: não bloqueia
  return data !== false;
}

/** O plano do estabelecimento inclui a função? Usado no link do cliente (ex.: cartão fidelidade). */
export async function businessHasModule(businessId: string, module: ModuleId): Promise<boolean> {
  try {
    const sub = await loadSubscription(createAdminClient(), businessId);
    return allowedModules(sub, accessOf(sub)).has(module);
  } catch {
    return true; // sem a chave secreta configurada: não esconde nada
  }
}
