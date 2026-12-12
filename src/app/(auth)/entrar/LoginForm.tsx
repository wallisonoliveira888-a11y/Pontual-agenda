"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signIn } from "../actions";
import { AuthCard, FormMessage } from "@/components/AuthCard";
import { PasswordInput } from "@/components/PasswordInput";

export function LoginForm({ linkError }: { linkError: boolean }) {
  const [state, action, pending] = useActionState(signIn, undefined);
  return (
    <AuthCard title="Entrar no painel">
      <form action={action} className="space-y-4">
        {linkError && !state && (
          <FormMessage state={{ error: "Esse link expirou ou já foi usado. Entre com e-mail e senha." }} />
        )}
        <FormMessage state={state} />
        <div>
          <label className="label" htmlFor="email">E-mail</label>
          <input className="input" id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div>
          <label className="label" htmlFor="password">Senha</label>
          <PasswordInput id="password" name="password" autoComplete="current-password" required />
        </div>
        <button className="btn-primary w-full" disabled={pending}>{pending ? "Entrando..." : "Entrar"}</button>
        <div className="flex justify-between text-sm">
          <Link href="/esqueci" className="text-slate-500 hover:underline">Esqueci a senha</Link>
          <Link href="/cadastro" className="font-semibold text-coral hover:underline">Criar conta</Link>
        </div>
      </form>
    </AuthCard>
  );
}
