"use client";

import { useState } from "react";
import { concludeAppointment } from "@/app/painel/(app)/actions";
import { PAYMENT_METHODS } from "@/lib/cash";
import { formatMoney, moneyInputValue } from "@/lib/format";

/** Botão "Concluir" que pergunta como o cliente pagou. */
export function DoneButton({ id, priceCents, packageLabel, prepaidCents }: { id: string; priceCents: number | null; packageLabel?: string; prepaidCents?: number | null }) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState(packageLabel ? "pacote" : "pix");
  const [paid, setPaid] = useState(packageLabel ? "0,00" : moneyInputValue(priceCents));
  if (!open) {
    return (
      <button type="button" className="btn-dark px-3 py-1.5 text-xs" onClick={() => setOpen(true)}>✓ Concluir</button>
    );
  }
  return (
    <form action={concludeAppointment} className="w-full space-y-2 rounded-xl border border-slate-200 bg-paper p-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="payment_method" value={method} />
      <p className="text-sm font-medium">Como pagou?</p>
      <div className="flex flex-wrap gap-2">
        {packageLabel && (
          <button
            type="button" onClick={() => { setMethod("pacote"); setPaid("0,00"); }}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium ${method === "pacote" ? "border-violet-700 bg-violet-700 text-white" : "border-violet-300 bg-white text-violet-800"}`}
          >
            📦 {packageLabel}
          </button>
        )}
        {PAYMENT_METHODS.map((m) => (
          <button
            type="button" key={m.value} onClick={() => { if (method === "pacote") setPaid(moneyInputValue(priceCents)); setMethod(m.value); }}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium ${method === m.value ? "border-navy bg-navy text-white" : "border-slate-300 bg-white"}`}
          >
            {m.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-sm text-slate-600">Valor R$</label>
        <input name="paid" inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} placeholder="0,00" className="input w-28 py-1.5 text-sm" />
        <button className="btn-dark px-3 py-1.5 text-xs">Confirmar</button>
        <button type="button" className="text-xs text-slate-500" onClick={() => setOpen(false)}>Voltar</button>
      </div>
      {prepaidCents ? <p className="hint">Já pagou {formatMoney(prepaidCents)} no Pix antes. Deixe no valor o total do atendimento.</p> : null}
      {method === "pacote" && <p className="hint">Usa 1 atendimento do pacote/plano. Coloque valor só se cobrou algo a mais.</p>}
    </form>
  );
}
