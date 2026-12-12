"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { finalizeDay } from "./actions";
import { PAYMENT_METHODS } from "@/lib/cash";
import { formatMoney, moneyInputValue, parseMoney } from "@/lib/format";

export type FinalizeItem = {
  id: string;
  day: string;
  dayLabel: string;
  time: string;
  customer: string;
  services: string;
  professional: string;
  priceCents: number | null;
  packageLabel?: string;
};

export function FinalizeForm({ items, next, showProfessional }: { items: FinalizeItem[]; next: string; showProfessional: boolean }) {
  const [state, action, pending] = useActionState(finalizeDay, undefined);
  const [came, setCame] = useState<Record<string, boolean>>(() => Object.fromEntries(items.map((i) => [i.id, true])));
  const [method, setMethod] = useState<Record<string, string>>(() => Object.fromEntries(items.map((i) => [i.id, i.packageLabel ? "pacote" : "pix"])));
  const [paid, setPaid] = useState<Record<string, string>>(() => Object.fromEntries(items.map((i) => [i.id, i.packageLabel ? "0,00" : moneyInputValue(i.priceCents)])));
  const days = [...new Set(items.map((i) => i.day))];

  const total = items.reduce((t, i) => {
    if (!came[i.id]) return t;
    const v = parseMoney(paid[i.id]);
    return t + (v && !Number.isNaN(v) ? v : 0);
  }, 0);
  const missing = items.filter((i) => came[i.id] && !paid[i.id]).length;

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <div className="card flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">Forma de pagamento de todos:</span>
        {PAYMENT_METHODS.map((m) => (
          <button
            type="button" key={m.value} className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium hover:border-navy"
            onClick={() => setMethod(Object.fromEntries(items.map((i) => [i.id, i.packageLabel && method[i.id] === "pacote" ? "pacote" : m.value])))}
          >
            {m.label}
          </button>
        ))}
      </div>

      {days.map((d) => (
        <section key={d} className="space-y-2">
          {days.length > 1 && <h2 className="font-semibold capitalize text-navy">{items.find((i) => i.day === d)?.dayLabel}</h2>}
          <ul className="space-y-2">
            {items.filter((i) => i.day === d).map((i) => (
              <li key={i.id} className={`card space-y-2 py-3 ${came[i.id] ? "" : "bg-red-50/60"}`}>
                <input type="hidden" name="id" value={i.id} />
                <input type="hidden" name={`method_${i.id}`} value={method[i.id]} />
                <div className="flex items-start justify-between gap-3">
                  <div className="text-sm">
                    <p><b>{i.time}</b> · {i.customer}</p>
                    <p className="text-slate-500">{i.services}{showProfessional && i.professional && <> · {i.professional}</>}</p>
                  </div>
                  <label className="flex shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold has-[:checked]:border-emerald-600 has-[:checked]:bg-emerald-50 has-[:checked]:text-emerald-800 border-red-300 bg-white text-red-700">
                    <input type="checkbox" name={`came_${i.id}`} checked={came[i.id]} onChange={(e) => setCame({ ...came, [i.id]: e.target.checked })} className="h-4 w-4 accent-emerald-600" />
                    {came[i.id] ? "Veio" : "Faltou"}
                  </label>
                </div>
                {came[i.id] && (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={method[i.id]} className="input w-auto py-1.5 text-sm"
                      onChange={(e) => {
                        const v = e.target.value;
                        setMethod({ ...method, [i.id]: v });
                        if (v === "pacote") setPaid({ ...paid, [i.id]: "0,00" });
                        else if (method[i.id] === "pacote") setPaid({ ...paid, [i.id]: moneyInputValue(i.priceCents) });
                      }}
                    >
                      {i.packageLabel && <option value="pacote">📦 {i.packageLabel}</option>}
                      {PAYMENT_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                    </select>
                    <span className="text-sm text-slate-500">R$</span>
                    <input
                      name={`paid_${i.id}`} inputMode="decimal" placeholder="0,00" value={paid[i.id]}
                      onChange={(e) => setPaid({ ...paid, [i.id]: e.target.value })}
                      className={`input w-28 py-1.5 text-sm ${paid[i.id] ? "" : "border-amber-400 bg-amber-50"}`}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}

      <div className="card space-y-3">
        <p className="text-sm">
          {items.filter((i) => came[i.id]).length} vieram, {items.filter((i) => !came[i.id]).length} faltaram ·
          Total <b>{formatMoney(total) || "R$ 0,00"}</b>
        </p>
        {missing > 0 && <p className="text-xs text-amber-700">{missing} atendimento(s) sem valor. Pode deixar em branco se não cobrou.</p>}
        {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
        <div className="flex gap-3">
          <button className="btn-primary" disabled={pending}>{pending ? "Salvando..." : "Finalizar"}</button>
          <Link href="/painel" className="btn-ghost">Voltar</Link>
        </div>
      </div>
    </form>
  );
}
