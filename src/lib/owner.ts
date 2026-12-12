import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Business } from "@/lib/types";
import { accessOf, allowedModules, applyPlan, loadSubscription } from "@/lib/subscription";

export const getOwner = cache(async () => {
  const supabase = await createClient();
  // Lê o login direto do token assinado (rápido, sem ida extra ao servidor de login)
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/entrar");
  const user = {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : undefined,
    user_metadata: (claims.user_metadata ?? {}) as Record<string, unknown>,
  };
  const { data: business, error } = await supabase
    .from("businesses")
    .select("*")
    .eq("owner_id", user.id)
    .maybeSingle<Business>();
  if (error) throw new Error(`Erro ao carregar o estabelecimento: ${error.message}`);
  if (!business) return { supabase, user, business, subscription: null, access: accessOf(null), modules: allowedModules(null, accessOf(null)) };
  // Plano: funções fora do plano ficam desligadas na tela (os dados continuam guardados)
  const subscription = await loadSubscription(supabase, business.id);
  const access = accessOf(subscription);
  const modules = allowedModules(subscription, access);
  return { supabase, user, business: applyPlan(business, modules), subscription, access, modules };
});

export async function requireBusiness() {
  const owner = await getOwner();
  if (!owner.business) redirect("/painel/comecar");
  return { ...owner, business: owner.business };
}
