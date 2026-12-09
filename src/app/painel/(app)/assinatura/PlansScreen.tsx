import { createClient } from "@/lib/supabase/server";
import { accessOf, loadSubscription, type Subscription } from "@/lib/subscription";
import { syncBusiness } from "@/lib/mercadopago";
import { getPeriod, getPlan } from "@/lib/plans";
import { whatsappLink } from "@/lib/format";
import type { Business } from "@/lib/types";
import { PlanPicker } from "./PlanPicker";
import { cancelAutoRenew } from "./actions";

const MESSAGES: Record<string, { text: string; cls: string }> = {
  ok: { text: "Pagamento aprovado! Obrigado por assinar o Pontual.", cls: "bg-emerald-50 text-emerald-800" },
  assinatura: { text: "Assinatura feita! A cobrança no cartão renova sozinha todo mês.", cls: "bg-emerald-50 text-emerald-800" },
  pendente: { text: "Pagamento em análise. Assim que o Mercado Pago confirmar (no Pix costuma ser na hora), sua assinatura é liberada. Atualize a página em instantes.", cls: "bg-amber-50 text-amber-800" },
  recusado: { text: "O pagamento foi recusado. Tente outro cartão ou pague no Pix.", cls: "bg-red-50 text-red-700" },
  cancelado: { text: "Pagamento não concluído. Você pode tentar de novo quando quiser.", cls: "bg-slate-100 text-slate-700" },
};

/** Confere no Mercado Pago se há pagamento ainda não registrado (no máximo a cada 30 s). */
export async function freshSubscription(business: Business): Promise<Subscription | null> {
  const supabase = await createClient();
  const sub = await loadSubscription(supabase, business.id);
  if (sub && (sub.pending_ref || sub.mp_preapproval_id)) {
    const last = sub.synced_at ? new Date(sub.synced_at).getTime() : 0;
    if (Date.now() - last > 30_000) {
      await syncBusiness(sub).catch((e) => console.error("[assinatura] sync:", e));
      return loadSubscription(supabase, business.id);
    }
  }
  return sub;
}

export async function PlansScreen({ business, email, result, blocked }: { business: Business; email: string; result?: string; blocked?: boolean }) {
  const supabase = await createClient();
  const sub = await freshSubscription(business);
  const access = accessOf(sub);
  const { count } = await supabase.from("professionals").select("id", { count: "exact", head: true }).eq("business_id", business.id).eq("active", true);
  const fmt = (d: Date | null) => (d ? d.toLocaleDateString("pt-BR", { timeZone: business.timezone, day: "2-digit", month: "long", year: "numeric" }) : "");
  const plan = getPlan(sub?.plan);
  const period = getPeriod(sub?.period);
  const autoRenew = sub?.mp_preapproval_id && sub.mp_preapproval_status === "authorized";
  const contact = process.env.NEXT_PUBLIC_CONTACT_WHATSAPP;
  const msg = result ? MESSAGES[result] : undefined;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-navy">{blocked ? "Seu teste grátis terminou" : "Plano e assinatura"}</h1>
        {blocked && (
          <p className="mt-1 text-sm text-slate-600">
            Para continuar usando a agenda, escolha um plano. Seus dados, clientes e horários continuam guardados. Enquanto isso, o link de agendamento fica pausado.
          </p>
        )}
      </div>

      {msg && <p className={`rounded-xl px-3 py-2 text-sm ${msg.cls}`}>{msg.text}</p>}

      {!blocked && (
        <section className="card space-y-2 text-sm">
          {access.state === "courtesy" && <p className="font-semibold text-navy">Sua conta está liberada sem cobrança.</p>}
          {access.state === "trial" && (
            <p>
              <span className="font-semibold text-navy">Teste grátis: falta{access.daysLeft === 1 ? "" : "m"} {access.daysLeft} dia{access.daysLeft === 1 ? "" : "s"}</span>{" "}
              (até {fmt(access.until)}). Pode assinar agora: o tempo de teste que sobrou não se perde.
            </p>
          )}
          {access.state === "active" && (
            <p>
              <span className="font-semibold text-navy">Plano {plan?.name ?? ""}{period ? ` ${period.label.toLowerCase()}` : ""}</span>, pago até {fmt(access.until)}.
            </p>
          )}
          {access.state === "grace" && (
            <p className="text-amber-800">
              <span className="font-semibold">Seu plano venceu.</span> Ainda dá para usar até {fmt(access.until)}. Renove abaixo para não ser bloqueado.
            </p>
          )}
          {sub?.mp_preapproval_id && sub.mp_preapproval_status === "pending" && access.state !== "active" && (
            <p className="text-slate-500">Assinatura no cartão aguardando confirmação do Mercado Pago.</p>
          )}
          {autoRenew && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-slate-600">Renovação automática no cartão: ligada.</p>
              <form action={cancelAutoRenew}>
                <button className="btn-danger px-3 py-1.5 text-xs">Cancelar renovação</button>
              </form>
            </div>
          )}
          {sub?.mp_preapproval_id && sub.mp_preapproval_status === "cancelled" && access.state === "active" && (
            <p className="text-slate-500">Renovação automática cancelada. Seu acesso vale até o fim do período pago.</p>
          )}
        </section>
      )}

      {access.state !== "courtesy" && (
        <PlanPicker
          email={email}
          activeProfessionals={count ?? 0}
          currentPlan={access.state === "active" ? sub?.plan ?? null : null}
          contactLink={contact ? whatsappLink(contact, "Olá! Quero saber do plano Rede do Pontual Agenda.") : null}
        />
      )}

      <p className="text-xs text-slate-500">
        Pagamento processado pelo Mercado Pago. No cartão, a assinatura mensal renova sozinha e pode ser cancelada aqui quando quiser. No Pix e nos planos de 3, 6 e 12 meses, você paga uma vez e renova quando acabar.
      </p>
    </div>
  );
}
