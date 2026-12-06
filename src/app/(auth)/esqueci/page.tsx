"use client";

import Link from "next/link";
import { useActionState } from "react";
import { forgotPassword } from "../actions";
import { AuthCard, FormMessage } from "@/components/AuthCard";

export default function Page() {
  const [state, action, pending] = useActionState(forgotPassword, undefined);
  return (
    <AuthCard title="Recuperar senha">
      <form action={action} className="space-y-4">
        <FormMessage state={state} />
        <div>
          <label className="label" htmlFor="email">E-mail da conta</label>
          <input className="input" id="email" name="email" type="email" required />
        </div>
        <button className="btn-primary w-full" disabled={pending}>Enviar link</button>
        <p className="text-center text-sm"><Link href="/entrar" className="text-slate-500 hover:underline">Voltar</Link></p>
      </form>
    </AuthCard>
  );
}
