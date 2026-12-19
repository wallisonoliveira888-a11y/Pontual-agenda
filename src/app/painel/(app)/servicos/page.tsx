import type { Metadata } from "next";
import { requireBusiness } from "@/lib/owner";
import type { Combo, Service } from "@/lib/types";
import { ServiceForm, ComboForm } from "./forms";
import { ImportServices } from "./ImportServices";
import { getSegment } from "@/lib/segments";

export const metadata: Metadata = { title: "Serviços" };

export default async function Page() {
  const { supabase, business } = await requireBusiness();
  const ex = getSegment(business.business_type).ex;
  const [{ data: services }, { data: combos }] = await Promise.all([
    supabase.from("services").select("*").eq("business_id", business.id).order("sort").order("created_at").returns<Service[]>(),
    supabase.from("combos").select("*, combo_services(service_id)").eq("business_id", business.id).order("created_at").returns<Combo[]>(),
  ]);
  const list = services ?? [];
  const missingPrice = list.filter((s) => s.active && s.price_cents === null).length;

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div>
          <h1 className="text-xl font-bold text-navy">Serviços</h1>
          <p className="text-sm text-slate-500">Nome, tempo e preço de cada serviço. O cliente vê os serviços ativos no seu link.</p>
        </div>
        {missingPrice > 0 && (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {missingPrice} serviço(s) sem preço. Enquanto estiver em branco, o cliente vê “preço no local”.
          </p>
        )}
        <ImportServices existingNames={list.map((s) => s.name)} />
        <ul className="space-y-3">
          {list.map((s) => (
            <li key={s.id}><ServiceForm service={s} ex={ex} /></li>
          ))}
        </ul>
        <details className="card">
          <summary className="cursor-pointer font-semibold text-coral">+ Adicionar serviço</summary>
          <div className="mt-3"><ServiceForm ex={ex} /></div>
        </details>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-bold text-navy">Combinações</h2>
          <p className="text-sm text-slate-500">
            Quando o cliente escolhe vários serviços juntos, o tempo normal é a soma. Aqui você define um tempo e
            preço especial para combinações (ex.: {ex.combo}).
          </p>
        </div>
        <ul className="space-y-3">
          {(combos ?? []).map((c) => (
            <li key={c.id}><ComboForm combo={c} services={list} /></li>
          ))}
        </ul>
        {list.length >= 2 && (
          <details className="card">
            <summary className="cursor-pointer font-semibold text-coral">+ Criar combinação</summary>
            <div className="mt-3"><ComboForm services={list} /></div>
          </details>
        )}
      </section>
    </div>
  );
}
