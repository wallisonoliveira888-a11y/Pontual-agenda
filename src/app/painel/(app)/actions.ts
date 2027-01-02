"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/owner";
import { isAppointmentPayment } from "@/lib/cash";
import { parseMoney } from "@/lib/format";
import { after } from "next/server";
import { sendConfirmation } from "@/lib/whatsapp";

type ApptForConfirm = {
  status: string;
  starts_at: string;
  services_label: string;
  customers: { name: string; phone: string } | null;
  professionals: { name: string } | null;
  customer_address?: string | null;
};

const STATUSES = ["pending", "confirmed", "done", "no_show", "cancelled"] as const;

export async function setAppointmentStatus(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  const id = String(formData.get("id"));
  const status = String(formData.get("status")) as (typeof STATUSES)[number];
  if (!STATUSES.includes(status)) return;
  // Pedido com Pix antecipado: o dono recebeu o Pix ou resolveu aceitar sem ele
  const prepay = String(formData.get("prepay") ?? "");
  const withPrepay = status === "confirmed" && (prepay === "received" || prepay === "waived");
  const patch = status === "done" ? { status } : { status, payment_method: null, paid_cents: null, ...(withPrepay ? { prepay_status: prepay } : {}) };
  // Aceitar um pedido do link manda a confirmação automática para o cliente
  const before = status === "confirmed"
    ? (await supabase
        .from("appointments")
        .select(`status, starts_at, services_label, customers(name, phone), professionals(name)${business.home_service_mode !== undefined ? ", customer_address" : ""}`)
        .eq("id", id).eq("business_id", business.id)
        .maybeSingle<ApptForConfirm>()).data
    : null;
  let update = supabase.from("appointments").update(patch).eq("id", id).eq("business_id", business.id);
  // Se o prazo do Pix venceu enquanto a tela estava aberta, o horário pode já ser de outro cliente
  if (withPrepay) update = update.eq("status", "pending");
  const { error } = await update;
  if (!error && before?.status === "pending" && before.customers) {
    const c = before.customers;
    after(() => sendConfirmation({
      business, appointmentId: id, customerName: c.name, phone: c.phone,
      startsAt: before.starts_at, services: before.services_label, professional: before.professionals?.name ?? "",
      customerAddress: before.customer_address,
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
      payment_method: isAppointmentPayment(method) ? method : null,
      paid_cents: method === "pacote" ? (paid && !Number.isNaN(paid) ? paid : 0) : paid === null || Number.isNaN(paid) ? null : paid,
    })
    .eq("id", String(formData.get("id")))
    .eq("business_id", business.id);
  revalidatePath("/painel");
  revalidatePath("/painel/caixa");
}

/** Vende um produto junto ao atendimento (soma no valor e tira do estoque). */
export async function addSale(_: { error?: string; ok?: number } | undefined, formData: FormData) {
  const { supabase, business } = await requireBusiness();
  const appointmentId = String(formData.get("appointment_id"));
  const productId = String(formData.get("product_id") ?? "");
  const qty = Number.parseInt(String(formData.get("qty") ?? "1"), 10);
  if (!productId) return { error: "Escolha o produto." };
  if (!Number.isInteger(qty) || qty < 1 || qty > 999) return { error: "Quantidade inválida." };
  const [{ data: appt }, { data: product }] = await Promise.all([
    supabase.from("appointments").select("id, status").eq("id", appointmentId).eq("business_id", business.id).maybeSingle(),
    supabase.from("products").select("id, name, sale_price_cents").eq("id", productId).eq("business_id", business.id).eq("for_sale", true).maybeSingle(),
  ]);
  if (!appt || !["confirmed", "done"].includes(appt.status)) return { error: "Atendimento não encontrado." };
  if (!product || product.sale_price_cents === null) return { error: "Produto indisponível." };
  const { error } = await supabase.from("appointment_products").insert({
    business_id: business.id, appointment_id: appt.id, product_id: product.id, name: product.name,
    qty, unit_price_cents: product.sale_price_cents,
  });
  if (error) return { error: "Não foi possível registrar a venda." };
  revalidatePath("/painel");
  revalidatePath("/painel/caixa");
  revalidatePath("/painel/estoque");
  return { ok: Date.now() };
}

export async function removeSale(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  await supabase.from("appointment_products").delete().eq("id", String(formData.get("id"))).eq("business_id", business.id);
  revalidatePath("/painel");
  revalidatePath("/painel/caixa");
  revalidatePath("/painel/estoque");
}

/** Usa o prêmio da fidelidade (desconta os selos de um cartão). */
export async function redeemLoyalty(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  if (!business.loyalty_enabled) return;
  const customerId = String(formData.get("customer_id"));
  const appointmentId = String(formData.get("appointment_id") ?? "") || null;
  const { data } = await supabase.rpc("loyalty_status", { p_customer_ids: [customerId] });
  const st = (data ?? [])[0] as { stamps: number } | undefined;
  if (!st || st.stamps < (business.loyalty_goal ?? 10)) return;
  await supabase.from("loyalty_redemptions").insert({
    business_id: business.id, customer_id: customerId, appointment_id: appointmentId, reward: business.loyalty_reward ?? "Prêmio",
  });
  revalidatePath("/painel");
  revalidatePath(`/painel/clientes/${customerId}`);
}

export async function undoRedeem(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  const id = String(formData.get("id"));
  const { data } = await supabase.from("loyalty_redemptions").delete().eq("id", id).eq("business_id", business.id).select("customer_id").maybeSingle();
  revalidatePath("/painel");
  if (data) revalidatePath(`/painel/clientes/${data.customer_id}`);
}
