import type { Metadata } from "next";
import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { PlanLock } from "@/components/PlanLock";
import { formatMoney } from "@/lib/format";
import type { Service } from "@/lib/types";
import type { Product } from "@/lib/stock";
import { MaterialForm } from "../forms";
import { StockOff } from "../StockOff";
import { getSegment } from "@/lib/segments";

export const metadata: Metadata = { title: "Ficha de consumo" };

type Material = { service_id: string; product_id: string; qty: number };

export default async function Page() {
  const { supabase, business, modules } = await requireBusiness();
  if (!modules.has("stock")) return <PlanLock module="stock" title="Ficha de consumo" />;
  if (!business.stock_enabled && !business.sales_enabled) return <StockOff />;
  const [{ data: services }, { data: products }, { data: materials }] = await Promise.all([
    supabase.from("services").select("*").eq("business_id", business.id).eq("active", true).order("sort").order("created_at").returns<Service[]>(),
    supabase.from("products").select("id, name, unit, unit_cost_cents").eq("business_id", business.id).eq("active", true).order("name").returns<Product[]>(),
    supabase.from("service_materials").select("service_id, product_id, qty").returns<Material[]>(),
  ]);
  const prods = products ?? [];

  return (
    <div className="space-y-5">
      <div>
        <Link href="/painel/estoque" className="text-sm text-slate-500 hover:text-navy">‹ Estoque</Link>
        <h1 className="mt-1 text-xl font-bold text-navy">Ficha de consumo</h1>
        <p className="text-sm text-slate-500">
          Quanto de cada material um serviço gasta. Quando você conclui o atendimento, isso sai sozinho do estoque e o custo entra no lucro do Caixa.
          Combinações (ex.: {getSegment(business.business_type).ex.combo.split(" em ")[0]}) somam a ficha de cada serviço.
        </p>
      </div>

      {prods.length === 0 ? (
        <p className="card text-sm text-slate-600">
          Primeiro cadastre os produtos em <Link href="/painel/estoque" className="font-semibold text-coral">Estoque</Link>.
        </p>
      ) : (
        <ul className="space-y-3">
          {(services ?? []).map((s) => {
            const mine = (materials ?? []).filter((m) => m.service_id === s.id && prods.some((p) => p.id === m.product_id));
            const cost = mine.reduce((t, m) => t + Number(m.qty) * Number(prods.find((p) => p.id === m.product_id)?.unit_cost_cents ?? 0), 0);
            const available = prods.filter((p) => !mine.some((m) => m.product_id === p.id));
            return (
              <li key={s.id} className="card space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-semibold">{s.name}</p>
                  {mine.length > 0 && <p className="hint text-right">custo de material<br /><b className="text-sm text-navy">{formatMoney(Math.round(cost)) || "R$ 0,00"}</b></p>}
                </div>
                {mine.map((m) => (
                  <MaterialForm key={m.product_id} serviceId={s.id} products={prods} current={{ product_id: m.product_id, qty: m.qty }} />
                ))}
                {available.length > 0 && <MaterialForm key={available.map((p) => p.id).join()} serviceId={s.id} products={available} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
