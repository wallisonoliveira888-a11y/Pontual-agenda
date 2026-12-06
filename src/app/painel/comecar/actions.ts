"use server";

import { redirect } from "next/navigation";
import { getOwner } from "@/lib/owner";

export async function createBusiness(_: { error?: string } | undefined, formData: FormData) {
  const { supabase } = await getOwner();
  const { error } = await supabase.rpc("create_business", {
    p_name: String(formData.get("name") ?? "").trim(),
    p_slug: String(formData.get("slug") ?? "").trim().toLowerCase(),
    p_owner_name: String(formData.get("owner_name") ?? "").trim(),
    p_business_type: String(formData.get("business_type") ?? "barbearia"),
  });
  if (error) return { error: error.message };
  redirect("/painel?bemvindo=1");
}
