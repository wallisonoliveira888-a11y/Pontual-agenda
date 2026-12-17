import type { Metadata } from "next";
import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { PlanLock } from "@/components/PlanLock";
import { formatMoney } from "@/lib/format";
import { dateKey, dayLabel } from "@/lib/time";
import { kindLabel, remainingLabel, type ActivePackage } from "@/lib/packages";
import { TemplateForm, type Template } from "./forms";
import { toggleTemplate } from "./actions";
import { getSegment } from "@/lib/segments";

export const metadata: Metadata = { title: "Pacotes e planos" };

export default async function Page() {
  const { supabase, business, modules } = await requireBusiness();
  const ex = getSegment(business.business_type).ex;
  if (!modules.has("packages")) return <PlanLock module="packages" title="Pacotes e planos" />;
  if (!business.packages_enabled) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold text-navy">Pacotes e planos</h1>
        <p className="card text-sm text-slate-600">Pacotes e planos mensais estão desligados. Ligue em <Link href="/painel/ajustes" className="font-semibold text-coral">Ajustes</Link>.</p>
      </div>
    );
  }
  const today = dateKey(new Date(), business.timezone);
  const [{ data: templates }, { data: services }, { data: sold }] = await Promise.all([
    supabase.from("package_templates").select("*").eq("business_id", business.id).order("created_at").returns<Template[]>(),
    supabase.from("services").select("id, name").eq("business_id", business.id).eq("active", true).order("sort"),
    supabase.from("customer_packages").select("id, customer_id, customers(name)")
      .eq("business_id", business.id).is("cancelled_at", null).lte("starts_on", today).gte("ends_on", today)
      .returns<{ id: string; customer_id: string; customers: { name: string } | null }[]>(),
  ]);
  const ids = [...new Set((sold ?? []).map((s) => s.customer_id))];
  const { data: status } = ids.length ? await supabase.rpc("active_packages", { p_customer_ids: ids }) : { data: [] };
  const active = (status ?? []) as ActivePackage[];
  const nameOf = (cid: string) => (sold ?? []).find((s) => s.customer_id === cid)?.customers?.name ?? "Cliente";
  const svcNames = (ids: string[]) => (services ?? []).filter((s) => ids.includes(s.id)).map((s) => s.name).join(", ");
  const list = templates ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy">Pacotes e planos</h1>
        <p className="text-sm text-slate-500">
          Monte os pacotes (ex.: {ex.pack} pagos antes) e planos mensais (ex.: {ex.plan} por R$ 99/mês).
          Para vender, abra a ficha do cliente em <Link href="/painel/clientes" className="font-semibold text-coral">Clientes</Link>.
          Ao concluir o atendimento, escolha &quot;📦 Pacote&quot; e ele desconta sozinho.
        </p>
      </div>

      <section className="space-y-3">
        <ul className="space-y-3">
          {list.map((t) => (
            <li key={t.id} className={`card space-y-2 ${t.active ? "" : "opacity-60"}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{t.name} <span className="ml-1 rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-medium text-violet-800">{kindLabel(t.kind)}</span></p>
                  <p className="text-sm text-slate-500">
                    {formatMoney(t.price_cents)}{t.kind === "plano" ? " por mês" : ""} · {t.uses ? `${t.uses} atendimento${t.uses > 1 ? "s" : ""}` : "à vontade"}
                    {t.kind === "pacote" && ` · vale ${t.valid_days} dias`} · {svcNames(t.service_ids) || "sem serviços"}
                  </p>
                </div>
                <form action={toggleTemplate}>
                  <input type="hidden" name="id" value={t.id} />
                  <input type="hidden" name="active" value={t.active ? "0" : "1"} />
                  <button className="text-xs text-slate-400 hover:text-navy">{t.active ? "Parar de vender" : "Voltar a vender"}</button>
                </form>
              </div>
              <details>
                <summary className="cursor-pointer text-sm font-semibold text-slate-500">Editar</summary>
                <div className="mt-3"><TemplateForm template={t} services={services ?? []} ex={ex} /></div>
              </details>
            </li>
          ))}
        </ul>
        <details className="card" open={list.length === 0}>
          <summary className="cursor-pointer font-semibold text-coral">+ Criar pacote ou plano</summary>
          <div className="mt-3"><TemplateForm services={services ?? []} ex={ex} /></div>
        </details>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold text-navy">Clientes com pacote ou plano ativo ({active.length})</h2>
        {active.length === 0 ? (
          <p className="card text-sm text-slate-500">Ninguém ainda.</p>
        ) : (
          <ul className="card divide-y divide-slate-100 py-1 text-sm">
            {active.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><Link href={`/painel/clientes/${p.customer_id}`} className="font-semibold hover:underline">{nameOf(p.customer_id)}</Link> · {p.name}</span>
                <span className={p.remaining === 0 ? "text-red-600" : "text-slate-500"}>{remainingLabel(p)} · até {dayLabel(p.ends_on)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
