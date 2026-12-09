"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getOwner } from "@/lib/owner";
import { accessOf, loadSubscription } from "@/lib/subscription";
import { getPeriod, getPlan } from "@/lib/plans";
import { cancelPreapproval, createOneTimeCheckout, createRecurringCheckout, syncPreapproval } from "@/lib/mercadopago";

export type CheckoutState = { error?: string } | undefined;

async function siteUrl() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host && !host.startsWith("localhost")) return `https://${host}`;
  return (process.env.NEXT_PUBLIC_SITE_URL ?? `http://${host}`).replace(/\/$/, "");
}

export async function startCheckout(_: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const { supabase, user, business } = await getOwner();
  if (!business) redirect("/painel/comecar");
  const [planId, method] = String(formData.get("choice") ?? "").split("|");
  const plan = getPlan(planId);
  const period = getPeriod(String(formData.get("period")));
  const recurring = method === "recorrente";
  if (!plan || !period || plan.contactOnly) return { error: "Escolha um plano." };
  if (recurring && period.id !== "mensal") return { error: "A renovação automática é só no plano mensal." };

  if (plan.maxProfessionals !== null) {
    const { count } = await supabase.from("professionals").select("id", { count: "exact", head: true }).eq("business_id", business.id).eq("active", true);
    if ((count ?? 0) > plan.maxProfessionals) {
      return { error: `Você tem ${count} profissionais ativos e o plano ${plan.name} permite ${plan.maxProfessionals}. Escolha um plano maior ou desative alguém em Equipe.` };
    }
  }

  const email = String(formData.get("payer_email") ?? "").trim().toLowerCase() || user.email || "";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Informe um e-mail válido." };

  const sub = await loadSubscription(supabase, business.id);
  let url: string;
  try {
    if (recurring) {
      const access = accessOf(sub);
      const startAt = access.state === "trial" || access.state === "active" ? access.until : null;
      url = await createRecurringCheckout({
        businessId: business.id,
        payerEmail: email,
        plan: plan.id,
        siteUrl: await siteUrl(),
        startAt,
        previousPreapprovalId: sub?.mp_preapproval_id ?? null,
      });
    } else {
      url = await createOneTimeCheckout({ businessId: business.id, email, plan: plan.id, period: period.id, siteUrl: await siteUrl() });
    }
  } catch (e) {
    console.error("[assinatura] checkout:", e);
    return { error: "Não conseguimos abrir o pagamento agora. Tente de novo em alguns minutos." };
  }
  redirect(url);
}

export async function cancelAutoRenew() {
  const { supabase, business } = await getOwner();
  if (!business) return;
  const sub = await loadSubscription(supabase, business.id);
  if (!sub?.mp_preapproval_id) return;
  try {
    await cancelPreapproval(sub.mp_preapproval_id);
    await syncPreapproval(sub.mp_preapproval_id);
  } catch (e) {
    console.error("[assinatura] cancelar:", e);
  }
  revalidatePath("/painel/assinatura");
}
