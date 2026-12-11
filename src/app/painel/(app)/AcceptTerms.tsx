"use client";

import Link from "next/link";
import { useActionState } from "react";
import { acceptTerms } from "@/app/(auth)/actions";
import { FormMessage } from "@/components/AuthCard";

// Aparece para quem criou a conta antes dos Termos (ou quando os Termos mudam).
export function AcceptTerms({ updated }: { updated: boolean }) {
  const [state, action, pending] = useActionState(acceptTerms, undefined);
  return (
    <div className="card mx-auto max-w-md space-y-4 p-6">
      <h1 className="text-xl font-bold text-navy">{updated ? "Atualizamos nossos Termos" : "Termos de Uso e Privacidade"}</h1>
      <p className="text-sm text-slate-600">
        Para continuar usando o Pontual, leia e aceite os Termos de Uso e a Política de Privacidade. Eles explicam como
        funcionam o plano, o cancelamento e como cuidamos dos seus dados e dos dados dos seus clientes (LGPD).
      </p>
      <form action={action} className="space-y-4">
        <FormMessage state={state} />
        <label className="flex items-start gap-2 text-sm text-slate-600">
          <input type="checkbox" name="terms" value="1" required className="mt-0.5 h-4 w-4 shrink-0 accent-coral" />
          <span>
            Li e aceito os{" "}
            <Link href="/termos" target="_blank" className="font-semibold text-coral hover:underline">Termos de Uso</Link> e a{" "}
            <Link href="/privacidade" target="_blank" className="font-semibold text-coral hover:underline">Política de Privacidade</Link>.
          </span>
        </label>
        <button className="btn-primary w-full" disabled={pending}>{pending ? "Salvando..." : "Aceitar e continuar"}</button>
      </form>
    </div>
  );
}
