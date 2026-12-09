"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { startCheckout } from "./actions";
import { PERIODS, PLANS, priceFor, type PeriodId } from "@/lib/plans";
import { formatMoney } from "@/lib/format";

export function PlanPicker({
  email,
  activeProfessionals,
  currentPlan,
  contactLink,
}: {
  email: string;
  activeProfessionals: number;
  currentPlan: string | null;
  contactLink: string | null;
}) {
  const [periodId, setPeriodId] = useState<PeriodId>("mensal");
  const [state, action] = useActionState(startCheckout, undefined);
  const period = PERIODS.find((p) => p.id === periodId)!;

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="period" value={period.id} />

      <div className="flex flex-wrap gap-2">
        {PERIODS.map((p) => (
          <button
            type="button"
            key={p.id}
            onClick={() => setPeriodId(p.id)}
            className={`rounded-xl border px-3 py-2 text-sm font-medium ${
              p.id === periodId ? "border-navy bg-navy text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {p.label}
            {p.badge && <span className={`ml-1.5 text-xs ${p.id === periodId ? "text-coral" : "text-emerald-700"}`}>{p.badge}</span>}
          </button>
        ))}
      </div>

      {state?.error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}

      <div className="grid gap-3 sm:grid-cols-2">
        {PLANS.map((plan) => {
          const total = priceFor(plan, period);
          const perMonth = Math.round(total / period.months);
          const tooSmall = plan.maxProfessionals !== null && activeProfessionals > plan.maxProfessionals;
          return (
            <div key={plan.id} className={`card flex flex-col gap-3 ${plan.highlight ? "border-coral ring-1 ring-coral" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-lg font-bold text-navy">{plan.name}</h3>
                {currentPlan === plan.id && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">Seu plano</span>}
                {plan.highlight && currentPlan !== plan.id && <span className="rounded-full bg-coral/10 px-2 py-0.5 text-xs font-medium text-coral-dark">Mais completo</span>}
              </div>
              <div>
                {plan.contactOnly ? (
                  <p className="text-2xl font-bold text-navy">a partir de {formatMoney(plan.monthlyCents)}<span className="text-sm font-normal text-slate-500">/mês</span></p>
                ) : (
                  <>
                    <p className="text-2xl font-bold text-navy">{formatMoney(perMonth)}<span className="text-sm font-normal text-slate-500">/mês</span></p>
                    {period.months > 1 && (
                      <p className="text-xs text-slate-500">
                        {formatMoney(total)} a cada {period.months} meses
                        {perMonth < plan.monthlyCents && <span className="text-emerald-700"> (economia de {formatMoney(plan.monthlyCents * period.months - total)})</span>}
                      </p>
                    )}
                  </>
                )}
              </div>
              <ul className="flex-1 space-y-1 text-sm text-slate-600">
                {plan.features.map((f) => <li key={f}>✓ {f}</li>)}
              </ul>
              {plan.contactOnly ? (
                contactLink ? (
                  <a href={contactLink} target="_blank" className="btn-ghost w-full">Fale com a gente</a>
                ) : (
                  <p className="text-center text-sm text-slate-500">Fale com a gente para montar o plano da sua rede.</p>
                )
              ) : tooSmall ? (
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Você tem {activeProfessionals} profissionais ativos. Este plano permite {plan.maxProfessionals}.
                </p>
              ) : period.id === "mensal" ? (
                <div className="space-y-2">
                  <PayButtonFor plan={plan.id} method="recorrente" className={plan.highlight ? "btn-primary" : "btn-dark"}>
                    Assinar no cartão (renova sozinho)
                  </PayButtonFor>
                  <PayButtonFor plan={plan.id} method="avulso" className="btn-ghost">
                    Pagar 1 mês no Pix
                  </PayButtonFor>
                </div>
              ) : (
                <PayButtonFor plan={plan.id} method="avulso" className={plan.highlight ? "btn-primary" : "btn-dark"}>
                  Pagar {formatMoney(total)} (Pix ou cartão em até {period.months}x)
                </PayButtonFor>
              )}
            </div>
          );
        })}
      </div>

      <details className="text-sm text-slate-600">
        <summary className="cursor-pointer">Seu Mercado Pago usa outro e-mail?</summary>
        <div className="mt-2 space-y-1">
          <p className="text-xs text-slate-500">Na assinatura no cartão, o Mercado Pago pede que você entre com o mesmo e-mail informado aqui.</p>
          <input name="payer_email" type="email" defaultValue={email} className="input" />
        </div>
      </details>
    </form>
  );
}

// Cada botão manda o plano e a forma de pagamento junto com o formulário
function PayButtonFor({ plan, method, className, children }: { plan: string; method: string; className: string; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  const [clicked, setClicked] = useState(false);
  return (
    <button
      name="choice"
      value={`${plan}|${method}`}
      onClick={() => setClicked(true)}
      className={`${className} w-full`}
      disabled={pending}
    >
      {pending && clicked ? "Abrindo o Mercado Pago..." : children}
    </button>
  );
}
