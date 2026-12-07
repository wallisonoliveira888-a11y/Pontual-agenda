import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Business } from "@/lib/types";

export const getOwner = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/entrar");
  const { data: business, error } = await supabase
    .from("businesses")
    .select("*")
    .eq("owner_id", user.id)
    .maybeSingle<Business>();
  if (error) throw new Error(`Erro ao carregar o estabelecimento: ${error.message}`);
  return { supabase, user, business };
});

export async function requireBusiness() {
  const owner = await getOwner();
  if (!owner.business) redirect("/painel/comecar");
  return { ...owner, business: owner.business };
}
