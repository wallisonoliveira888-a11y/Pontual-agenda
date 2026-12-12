"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/owner";

export async function toggleReviewHidden(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  await supabase.from("reviews").update({ hidden: formData.get("hidden") === "1" })
    .eq("id", String(formData.get("id"))).eq("business_id", business.id);
  revalidatePath("/painel/avaliacoes");
  revalidatePath(`/${business.slug}`);
}
