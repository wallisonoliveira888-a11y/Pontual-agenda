"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/owner";

/** O dono tocou em "Lembrar": guarda para não lembrar (nem mandar automático) de novo. */
export async function markReminded(kind: "appointment" | "return", id: string) {
  const { supabase, business } = await requireBusiness();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  let customerId: string | null = null;
  if (kind === "appointment") {
    const { data } = await supabase.from("appointments").select("customer_id").eq("id", id).eq("business_id", business.id).maybeSingle<{ customer_id: string | null }>();
    if (!data) return;
    customerId = data.customer_id;
  } else {
    const { data } = await supabase.from("customers").select("id").eq("id", id).eq("business_id", business.id).maybeSingle();
    if (!data) return;
    customerId = id;
  }
  await supabase.from("reminders").insert({
    business_id: business.id,
    appointment_id: kind === "appointment" ? id : null,
    customer_id: customerId,
    kind,
    channel: "manual",
    status: "sent",
    ref: `manual:${kind}:${id}:${Date.now()}`,
  });
  // Sem revalidar: a pessoa volta do WhatsApp e continua na mesma lista, com o "✓ Lembrado"
}

/** Cliente pediu para não receber lembretes. */
export async function stopReminders(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  await supabase.from("customers").update({ no_reminders: true }).eq("id", String(formData.get("id"))).eq("business_id", business.id);
  revalidatePath("/painel/lembretes");
}
