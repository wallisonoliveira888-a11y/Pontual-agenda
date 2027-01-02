"use client";

import { useActionState } from "react";
import { createTemplates, registerNumber, sendTest, type SetupState } from "./actions";

function Msg({ state }: { state: SetupState }) {
  if (!state) return null;
  return state.error ? (
    <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>
  ) : (
    <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{state.ok}</p>
  );
}

export function RegisterForm() {
  const [state, action, pending] = useActionState(registerNumber, undefined);
  return (
    <form action={action} className="space-y-3">
      <div>
        <label className="label" htmlFor="pin">Crie um PIN de 6 números e anote</label>
        <input id="pin" name="pin" inputMode="numeric" pattern="\d{6}" maxLength={6} required autoComplete="off" className="input w-36" />
        <p className="hint mt-1">Se o número já tinha confirmação em duas etapas no WhatsApp, use o PIN que já existia.</p>
      </div>
      <button disabled={pending} className="btn-primary">{pending ? "Ativando..." : "Ativar número"}</button>
      <Msg state={state} />
    </form>
  );
}

export function TemplatesForm() {
  const [state, action, pending] = useActionState(createTemplates, undefined);
  return (
    <form action={action} className="space-y-3">
      <button disabled={pending} className="btn-primary">{pending ? "Enviando..." : "Cadastrar mensagens"}</button>
      <Msg state={state} />
    </form>
  );
}

export function TestForm() {
  const [state, action, pending] = useActionState(sendTest, undefined);
  return (
    <form action={action} className="space-y-3">
      <div>
        <label className="label" htmlFor="phone">Seu celular com DDD</label>
        <input id="phone" name="phone" inputMode="tel" required placeholder="(41) 99999-9999" className="input max-w-xs" />
      </div>
      <button disabled={pending} className="btn-primary">{pending ? "Enviando..." : "Mandar lembrete de teste"}</button>
      <Msg state={state} />
    </form>
  );
}
