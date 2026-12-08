"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/owner";
import { isPaymentMethod } from "@/lib/cash";
import { parseMoney } from "@/lib/format";

const STATUSES = ["pending", "confirmed", "done", "no_show", "cancelled"] as const;

export async function setAppointmentStatus(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  const id = String(formData.get("id"));
  const status = String(formData.get("status")) as (typeof STATUSES)[number];
  if (!STATUSES.includes(status)) return;
  const patch = status === "done" ? { status } : { status, payment_method: null, paid_cents: null };
  await supabase.from("appointments").update(patch).eq("id", id).eq("business_id", business.id);
  revalidatePath("/painel");
  revalidatePath("/painel/caixa");
}

/** Concluir perguntando a forma de pagamento e o valor cobrado. */
export async function concludeAppointment(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  const method = formData.get("payment_method");
  const paid = parseMoney(formData.get("paid"));
  await supabase
    .from("appointments")
    .update({
      status: "done",
      payment_method: isPaymentMethod(method) ? method : null,
      paid_cents: paid === null || Number.isNaN(paid) ? null : paid,
    })
    .eq("id", String(formData.get("id")))
    .eq("business_id", business.id);
  revalidatePath("/painel");
  revalidatePath("/painel/caixa");
}
