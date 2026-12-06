import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Business } from "@/lib/types";

export const getBusinessBySlug = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("businesses").select("*").eq("slug", slug.toLowerCase()).maybeSingle<Business>();
  return { supabase, business: data };
});
