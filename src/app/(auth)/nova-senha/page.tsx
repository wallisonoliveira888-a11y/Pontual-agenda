"use client";

import { useActionState } from "react";
import { updatePassword } from "../actions";
import { AuthCard, FormMessage } from "@/components/AuthCard";
import { PasswordInput } from "@/components/PasswordInput";

export default function Page() {
  const [state, action, pending] = useActionState(updatePassword, undefined);
  return (
    <AuthCard title="Criar nova senha">
      <form action={action} className="space-y-4">
        <FormMessage state={state} />
        <div>
          <label className="label" htmlFor="password">Nova senha</label>
          <PasswordInput id="password" name="password" minLength={6} required />
        </div>
        <button className="btn-primary w-full" disabled={pending}>Salvar senha</button>
      </form>
    </AuthCard>
  );
}
