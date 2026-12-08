"use client";

import { useActionState, useState } from "react";
import { closeCash } from "./actions";
import { formatMoney, parseMoney } from "@/lib/format";

export function CloseCashForm({ day, cashCents }: { day: string; cashCents: number }) {
  const [state, action, pending] = useActionState(closeCash, undefined);
  const [opening, setOpening] = useState("");
  const [counted, setCounted] = useState("");
  const o = parseMoney(opening) ?? 0;
  const c = parseMoney(counted);
  const expected = (Number.isNaN(o) ? 0 : o) + cashCents;
  const diff = c === null || Number.isNaN(c) ? null : c - expected;

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="day" value={day} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">Troco que tinha na gaveta ao abrir (R$)</label>
          <input name="opening" inputMode="decimal" className="input" placeholder="0,00" value={opening} onChange={(e) => setOpening(e.target.value)} />
        </div>
        <div>
          <label className="label">Dinheiro contado agora na gaveta (R$)</label>
          <input name="counted" inputMode="decimal" className="input" placeholder="0,00" value={counted} onChange={(e) => setCounted(e.target.value)} />
        </div>
      </div>
      <div className="rounded-xl bg-paper p-3 text-sm">
        <p>Deveria ter na gaveta: <b>{formatMoney(expected) || "R$ 0,00"}</b> <span className="text-slate-500">(troco + recebido em dinheiro)</span></p>
        {diff !== null && (
          <p className={diff === 0 ? "text-emerald-700" : diff > 0 ? "text-sky-700" : "text-red-600"}>
            {diff === 0 ? "Caixa batendo certinho ✓" : diff > 0 ? `Sobrando ${formatMoney(diff)}` : `Faltando ${formatMoney(-diff)}`}
          </p>
        )}
      </div>
      <div>
        <label className="label">Observação (opcional)</label>
        <input name="notes" className="input" placeholder="Ex.: paguei o entregador com dinheiro do caixa" />
      </div>
      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      <button className="btn-primary" disabled={pending}>{pending ? "Fechando..." : "Fechar caixa"}</button>
    </form>
  );
}
