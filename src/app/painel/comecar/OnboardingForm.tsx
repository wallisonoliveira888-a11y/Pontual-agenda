"use client";

import { useActionState, useState } from "react";
import { createBusiness } from "./actions";
import { AuthCard, FormMessage } from "@/components/AuthCard";
import { slugify } from "@/lib/format";

export function OnboardingForm({ ownerName }: { ownerName: string }) {
  const [state, action, pending] = useActionState(createBusiness, undefined);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);

  return (
    <AuthCard title="Vamos criar sua agenda">
      <form action={action} className="space-y-4">
        <FormMessage state={state} />
        <div>
          <label className="label" htmlFor="name">Nome do estabelecimento</label>
          <input
            className="input" id="name" name="name" required placeholder="Ex.: Barbearia do João"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!slugTouched) setSlug(slugify(e.target.value));
            }}
          />
        </div>
        <div>
          <label className="label" htmlFor="business_type">Tipo</label>
          <select className="input" id="business_type" name="business_type" defaultValue="barbearia">
            <option value="barbearia">Barbearia</option>
            <option value="salao">Salão de beleza</option>
            <option value="estetica">Estética</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="slug">Seu link de agendamento</label>
          <div className="flex items-center rounded-xl border border-slate-300 bg-white pl-3 focus-within:border-navy">
            <span className="whitespace-nowrap text-sm text-slate-500">pontualagenda.com.br/</span>
            <input
              className="w-full rounded-r-xl bg-transparent py-2.5 pr-3 text-base outline-none"
              id="slug" name="slug" required minLength={3} maxLength={40} pattern="[a-z0-9][a-z0-9\-]+[a-z0-9]"
              value={slug}
              onChange={(e) => { setSlugTouched(true); setSlug(slugify(e.target.value)); }}
            />
          </div>
          <p className="hint mt-1">É o endereço que você vai mandar para os clientes.</p>
        </div>
        <div>
          <label className="label" htmlFor="owner_name">Seu nome (como aparece para o cliente)</label>
          <input className="input" id="owner_name" name="owner_name" defaultValue={ownerName} required />
          <p className="hint mt-1">Você entra como o primeiro profissional. Depois dá para adicionar a equipe.</p>
        </div>
        <button className="btn-primary w-full" disabled={pending}>{pending ? "Criando..." : "Criar agenda"}</button>
      </form>
    </AuthCard>
  );
}
