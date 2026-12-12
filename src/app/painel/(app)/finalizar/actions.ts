"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireBusiness } from "@/lib/owner";
import { isAppointmentPayment } from "@/lib/cash";
import { parseMoney } from "@/lib/format";

export async function finalizeDay(_: { error?: string } | undefined, formData: FormData) {
  const { supabase, business, modules } = await requireBusiness();
  if (!modules.has("finance")) return { error: "Finalizar o dia faz parte do plano Profissional." };
  const ids = formData.getAll("id").map(String);
  if (!ids.length) return { error: "Nada para finalizar." };

  for (const id of ids) {
    const came = formData.get(`came_${id}`) === "on";
    const method = formData.get(`method_${id}`);
    const paid = parseMoney(formData.get(`paid_${id}`));
    if (Number.isNaN(paid)) return { error: "Algum valor está inválido. Use números, ex.: 35 ou 35,50." };
    const patch = came
      ? { status: "done", payment_method: isAppointmentPayment(method) ? method : null, paid_cents: method === "pacote" ? paid ?? 0 : paid }
      : { status: "no_show", payment_method: null, paid_cents: null };
    const { error } = await supabase.from("appointments").update(patch).eq("id", id).eq("business_id", business.id);
    if (error) return { error: error.message.startsWith("PACOTE:") ? error.message.slice(8) : "Não foi possível salvar. Tente de novo." };
  }

  revalidatePath("/painel");
  revalidatePath("/painel/caixa");
  const next = String(formData.get("next") ?? "/painel");
  redirect(next.startsWith("/painel") ? next : "/painel");
}
