"use client";

import { useActionState } from "react";
import { saveCustomer } from "../actions";
import { formatPhone } from "@/lib/format";

export function CustomerForm(props: { id: string; name: string; phone: string; notes: string; birthday: string }) {
  const [state, action, pending] = useActionState(saveCustomer, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={props.id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">Nome</label>
          <input name="name" defaultValue={props.name} required className="input" />
        </div>
        <div>
          <label className="label">WhatsApp</label>
          <input name="phone" inputMode="tel" defaultValue={formatPhone(props.phone)} placeholder="(41) 99999-9999" className="input" />
        </div>
        <div>
          <label className="label">Aniversário (opcional)</label>
          <input type="date" name="birthday" defaultValue={props.birthday} className="input" />
        </div>
      </div>
      <div>
        <label className="label">Anotações (preferências, como gosta do corte...)</label>
        <textarea name="notes" defaultValue={props.notes} rows={3} className="input" placeholder="Ex.: máquina 2 na lateral, tesoura em cima, não gosta de conversa" />
      </div>
      <div className="flex items-center gap-3">
        <button className="btn-dark" disabled={pending}>{pending ? "Salvando..." : "Salvar ficha"}</button>
        {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
        {state?.ok && !state.error && <span key={state.ok} className="animate-saved text-sm text-emerald-700">Salvo ✓</span>}
      </div>
    </form>
  );
}
