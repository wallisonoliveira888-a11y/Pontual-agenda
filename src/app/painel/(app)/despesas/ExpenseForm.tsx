"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { addExpense } from "./actions";
import { EXPENSE_CATEGORIES } from "@/lib/expenses";

export function ExpenseForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState(addExpense, undefined);
  const [fixed, setFixed] = useState(false);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);

  return (
    <form ref={ref} action={action} className="space-y-3">
      <div className="flex rounded-xl border border-slate-300 bg-white p-0.5 text-sm">
        <button type="button" onClick={() => setFixed(false)} className={`flex-1 rounded-lg px-3 py-1.5 ${!fixed ? "bg-navy text-white" : "text-slate-600"}`}>Uma vez só</button>
        <button type="button" onClick={() => setFixed(true)} className={`flex-1 rounded-lg px-3 py-1.5 ${fixed ? "bg-navy text-white" : "text-slate-600"}`}>Todo mês (fixa)</button>
      </div>
      {fixed && <input type="hidden" name="fixed" value="on" />}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">O que foi</label>
          <input name="description" required maxLength={80} className="input" placeholder={fixed ? "Ex.: Aluguel" : "Ex.: Compra de lâminas"} />
        </div>
        <div>
          <label className="label">Categoria</label>
          <select name="category" className="input" defaultValue={fixed ? "aluguel" : "produtos"} key={String(fixed)}>
            {EXPENSE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Valor (R$)</label>
          <input name="amount" required inputMode="decimal" className="input" placeholder="0,00" />
        </div>
        {fixed ? (
          <div>
            <label className="label">Vence todo dia</label>
            <input name="day_of_month" type="number" min={1} max={31} required className="input" placeholder="Ex.: 10" />
          </div>
        ) : (
          <div>
            <label className="label">Data</label>
            <input name="date" type="date" required defaultValue={today} className="input" />
          </div>
        )}
      </div>
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={pending}>{pending ? "Salvando..." : "Adicionar despesa"}</button>
        {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
        {state?.ok && !state.error && <span key={state.ok} className="animate-saved text-sm text-emerald-700">Adicionada ✓</span>}
      </div>
    </form>
  );
}
