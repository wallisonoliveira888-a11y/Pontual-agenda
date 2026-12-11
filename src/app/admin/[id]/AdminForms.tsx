"use client";

import { useActionState } from "react";
import { changeTrial, endPlan, grantPlan, setCourtesy, type AdminState } from "../actions";

function Msg({ state }: { state: AdminState }) {
  if (!state) return null;
  return state.error ? (
    <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>
  ) : (
    <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{state.ok}</p>
  );
}

const confirmSubmit = (text: string) => (e: React.FormEvent) => {
  if (!window.confirm(text)) e.preventDefault();
};

export function AdminForms(props: {
  businessId: string;
  plans: { id: string; name: string }[];
  currentPlan: string;
  courtesy: boolean;
  hasPaid: boolean;
  inTrial: boolean;
  autoRenew: boolean;
}) {
  const [grantState, grant, granting] = useActionState(grantPlan, undefined);
  const [endState, end, ending] = useActionState(endPlan, undefined);
  const [trialState, trial, trialing] = useActionState(changeTrial, undefined);
  const [courtesyState, courtesy, courtesying] = useActionState(setCourtesy, undefined);
  const id = <input type="hidden" name="business_id" value={props.businessId} />;

  return (
    <div className="space-y-4">
      <section className="card space-y-3">
        <div>
          <h2 className="font-semibold text-navy">Liberar plano sem cobrança</h2>
          <p className="hint">Soma ao que já estava pago. Ex.: Profissional por 1 mês para alguém testar.</p>
        </div>
        <form action={grant} className="space-y-3">
          {id}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="label">Plano</label>
              <select name="plan" defaultValue={props.currentPlan} className="input">
                {props.plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Por quanto tempo</label>
              <input name="amount" type="number" min={1} max={730} defaultValue={1} required className="input" />
            </div>
            <div>
              <label className="label">&nbsp;</label>
              <select name="unit" defaultValue="meses" className="input">
                <option value="meses">mês(es)</option>
                <option value="dias">dia(s)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="label">Anotação (opcional)</label>
            <input name="note" maxLength={200} placeholder="Ex.: teste do meu irmão" className="input" />
          </div>
          <button disabled={granting} className="btn-primary">{granting ? "Liberando..." : "Liberar plano"}</button>
          <Msg state={grantState} />
        </form>
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold text-navy">Teste grátis</h2>
        <form action={trial} className="flex flex-wrap items-end gap-2">
          {id}
          <div>
            <label className="label">Dar mais dias de teste</label>
            <input name="days" type="number" min={1} max={365} defaultValue={7} className="input w-28" />
          </div>
          <button disabled={trialing} className="btn-ghost">Estender teste</button>
        </form>
        {props.inTrial && (
          <form action={trial} onSubmit={confirmSubmit("Encerrar o teste grátis agora?")}>
            {id}
            <input type="hidden" name="end" value="1" />
            <button disabled={trialing} className="btn-danger px-3 py-1.5 text-xs">Encerrar teste grátis agora</button>
          </form>
        )}
        <Msg state={trialState} />
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold text-navy">Cancelar / cortesia</h2>
        {props.hasPaid && (
          <form action={end} onSubmit={confirmSubmit("Encerrar o plano agora? Se o teste grátis já acabou, a conta fica bloqueada.")} className="space-y-1">
            {id}
            <button disabled={ending} className="btn-danger">Encerrar plano pago/liberado agora</button>
            {props.autoRenew && (
              <p className="hint text-amber-700">Atenção: esta conta tem cartão com renovação automática no Mercado Pago. Encerrar aqui não para a cobrança: o dono cancela na aba Plano, ou você cancela no Mercado Pago.</p>
            )}
          </form>
        )}
        <Msg state={endState} />
        <form action={courtesy} onSubmit={confirmSubmit(props.courtesy ? "Desligar a cortesia?" : "Liberar esta conta para sempre, sem cobrança?")} className="space-y-1">
          {id}
          <input type="hidden" name="on" value={props.courtesy ? "0" : "1"} />
          <button disabled={courtesying} className={props.courtesy ? "btn-danger" : "btn-ghost"}>
            {props.courtesy ? "Desligar cortesia" : "Ligar cortesia (grátis para sempre)"}
          </button>
          <p className="hint">Cortesia libera tudo, sem limite de profissionais. Bom para contas de teste suas.</p>
        </form>
        <Msg state={courtesyState} />
      </section>
    </div>
  );
}
