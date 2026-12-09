import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** O estabelecimento está com a assinatura em dia (ou em teste)? Usado no link do cliente. */
export async function businessIsActive(supabase: SupabaseClient, businessId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("business_is_active", { p_business_id: businessId });
  if (error) return true; // banco ainda não atualizado: não bloqueia
  return data !== false;
}
