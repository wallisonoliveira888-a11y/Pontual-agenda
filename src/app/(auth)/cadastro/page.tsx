"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signUp } from "../actions";
import { AuthCard, FormMessage } from "@/components/AuthCard";
import { PasswordInput } from "@/components/PasswordInput";

export default function Page() {
  const [state, action, pending] = useActionState(signUp, undefined);
  return (
    <AuthCard title="Criar sua conta">
      <form action={action} className="space-y-4">
        <FormMessage state={state} />
        <div>
          <label className="label" htmlFor="name">Seu nome</label>
          <input className="input" id="name" name="name" autoComplete="name" required />
        </div>
        <div>
          <label className="label" htmlFor="email">E-mail</label>
          <input className="input" id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div>
          <label className="label" htmlFor="password">Senha</label>
          <PasswordInput id="password" name="password" minLength={6} autoComplete="new-password" required />
          <p className="hint mt-1">Pelo menos 6 caracteres.</p>
        </div>
        <label className="flex items-start gap-2 text-sm text-slate-600">
          <input type="checkbox" name="terms" value="1" required className="mt-0.5 h-4 w-4 shrink-0 accent-coral" />
          <span>
            Li e aceito os{" "}
            <Link href="/termos" target="_blank" className="font-semibold text-coral hover:underline">Termos de Uso</Link> e a{" "}
            <Link href="/privacidade" target="_blank" className="font-semibold text-coral hover:underline">Política de Privacidade</Link>.
          </span>
        </label>
        <button className="btn-primary w-full" disabled={pending}>{pending ? "Criando..." : "Criar conta"}</button>
        <p className="text-center text-sm text-slate-500">
          Já tem conta? <Link href="/entrar" className="font-semibold text-coral hover:underline">Entrar</Link>
        </p>
      </form>
    </AuthCard>
  );
}
