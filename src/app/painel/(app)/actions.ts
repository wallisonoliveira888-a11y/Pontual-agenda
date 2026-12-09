"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/owner";
import { isPaymentMethod } from "@/lib/cash";
import { parseMoney } from "@/lib/format";
import { after } from "next/server";
import { sendConfirmation } from "@/lib/whatsapp";

type ApptForConfirm = {
  status: string;
  starts_at: string;
  services_label: string;
  customers: { name: string; phone: string } | null;
  professionals: { name: string } | null;
};

const STATUSES = ["pending", "confirmed", "done", "no_show", "cancelled"] as const;

export async function setAppointmentStatus(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  const id = String(formData.get("id"));
  const status = String(formData.get("status")) as (typeof STATUSES)[number];
  if (!STATUSES.includes(status)) return;
  const patch = status === "done" ? { status } : { status, payment_method: null, paid_cents: null };
  // Aceitar um pedido do link manda a confirmação automática para o cliente
  const before = status === "confirmed"
    ? (await supabase
        .from("appointments")
        .select("status, starts_at, services_label, customers(name, phone), professionals(name)")
        .eq("id", id).eq("business_id", business.id)
        .maybeSingle<ApptForConfirm>()).data
    : null;
  const { error } = await supabase.from("appointments").update(patch).eq("id", id).eq("business_id", business.id);
  if (!error && before?.status === "pending" && before.customers) {
    const c = before.customers;
    after(() => sendConfirmation({
      business, appointmentId: id, customerName: c.name, phone: c.phone,
      startsAt: before.starts_at, services: before.services_label, professional: before.professionals?.name ?? "",
    }));
  }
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
