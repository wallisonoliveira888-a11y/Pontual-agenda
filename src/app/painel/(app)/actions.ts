"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/owner";

const STATUSES = ["pending", "confirmed", "done", "no_show", "cancelled"] as const;

export async function setAppointmentStatus(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  const id = String(formData.get("id"));
  const status = String(formData.get("status")) as (typeof STATUSES)[number];
  if (!STATUSES.includes(status)) return;
  await supabase.from("appointments").update({ status }).eq("id", id).eq("business_id", business.id);
  revalidatePath("/painel");
}
