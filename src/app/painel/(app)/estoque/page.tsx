import type { Metadata } from "next";
import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { PlanLock } from "@/components/PlanLock";
import { formatMoney } from "@/lib/format";
import { dateKey, dayLabel, timeLabel } from "@/lib/time";
import { MOVEMENT_LABEL, formatQty, formatUnitCost, type Product } from "@/lib/stock";
import { AdjustForm, EntryForm, ProductForm } from "./forms";
import { toggleProduct } from "./actions";
import { StockOff } from "./StockOff";
import { getSegment } from "@/lib/segments";

export const metadata: Metadata = { title: "Estoque" };

type Movement = {
  id: string; product_id: string; kind: string; qty: number; cost_cents: number; note: string | null; created_at: string;
};

export default async function Page() {
  const { supabase, business, modules } = await requireBusiness();
  if (!modules.has("stock") && !modules.has("sales")) return <PlanLock module="stock" title="Estoque" />;
  if (!business.stock_enabled && !business.sales_enabled) return <StockOff />;
  const tz = business.timezone;
  const ex = getSegment(business.business_type).ex;
  const [{ data: products }, { data: movements }, { count: materialsCount }] = await Promise.all([
    supabase.from("products").select("*").eq("business_id", business.id).order("name").returns<Product[]>(),
    supabase.from("stock_movements").select("id, product_id, kind, qty, cost_cents, note, created_at")
      .eq("business_id", business.id).order("created_at", { ascending: false }).limit(30).returns<Movement[]>(),
    supabase.from("service_materials").select("service_id", { count: "exact", head: true }),
  ]);
  const all = products ?? [];
  const active = all.filter((p) => p.active);
  const inactive = all.filter((p) => !p.active);
  const low = active.filter((p) => Number(p.stock_qty) <= Number(p.min_qty));
  const value = active.reduce((t, p) => t + Math.max(Number(p.stock_qty), 0) * Number(p.unit_cost_cents), 0);
  const nameOf = (id: string) => all.find((p) => p.id === id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy">Estoque</h1>
          <p className="text-sm text-slate-500">{business.stock_enabled ? "Produtos e materiais. Ao concluir um atendimento, o que está na ficha de consumo do serviço sai sozinho do estoque." : "Produtos que você vende junto com o atendimento."}</p>
        </div>
        {business.stock_enabled && <Link href="/painel/estoque/ficha" className="btn-primary">Ficha de consumo</Link>}
      </div>

      {business.stock_enabled && active.length > 0 && !materialsCount && (
        <p className="rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-900">
          Próximo passo: diga quanto cada serviço usa em <Link href="/painel/estoque/ficha" className="font-semibold underline">Ficha de consumo</Link>. Assim o estoque baixa sozinho.
        </p>
      )}

      {low.length > 0 && (
        <div className="card border-amber-300 bg-amber-50">
          <p className="font-semibold text-amber-900">Hora de comprar</p>
          <ul className="mt-1 text-sm text-amber-900">
            {low.map((p) => <li key={p.id}>{p.name}: {Number(p.stock_qty) <= 0 ? "acabou" : `só ${formatQty(p.stock_qty, p.unit)}`}</li>)}
          </ul>
        </div>
      )}

      {active.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          <div className="card p-3"><p className="text-xl font-bold text-navy">{active.length}</p><p className="hint">produtos</p></div>
          <div className="card p-3"><p className="text-xl font-bold text-navy">{formatMoney(Math.round(value)) || "R$ 0,00"}</p><p className="hint">valor em estoque (pelo custo)</p></div>
        </div>
      )}

      <ul className="space-y-3">
        {active.map((p) => {
          const isLow = Number(p.stock_qty) <= Number(p.min_qty);
          return (
            <li key={p.id} className="card space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{p.name}</p>
                  <p className="hint">{p.for_sale && business.sales_enabled && p.sale_price_cents ? <>à venda por {formatMoney(p.sale_price_cents)} · </> : null}custo {formatUnitCost(p.unit_cost_cents)} por {p.unit === "un" ? "unidade" : p.unit}{Number(p.min_qty) > 0 && <> · avisa com {formatQty(p.min_qty, p.unit)}</>}</p>
                </div>
                <p className={`shrink-0 text-lg font-bold ${isLow ? "text-red-600" : "text-navy"}`}>{formatQty(p.stock_qty, p.unit)}</p>
              </div>
              <EntryForm product={p} />
              <details>
                <summary className="cursor-pointer text-sm font-semibold text-slate-500">Ajustar contagem ou editar</summary>
                <div className="mt-3 space-y-4">
                  <AdjustForm product={p} />
                  <div className="border-t border-slate-100 pt-3"><ProductForm product={p} sales={business.sales_enabled} ex={ex} /></div>
                  <form action={toggleProduct}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="active" value="0" />
                    <button className="text-xs text-slate-400 hover:text-red-600">Não uso mais este produto</button>
                  </form>
                </div>
              </details>
            </li>
          );
        })}
      </ul>

      <details className="card" open={active.length === 0}>
        <summary className="cursor-pointer font-semibold text-coral">+ Cadastrar produto</summary>
        <div className="mt-3"><ProductForm sales={business.sales_enabled} ex={ex} /></div>
      </details>

      {inactive.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm text-slate-500">Produtos que não uso mais ({inactive.length})</summary>
          <ul className="mt-2 space-y-1">
            {inactive.map((p) => (
              <li key={p.id} className="flex items-center justify-between text-sm">
                <span>{p.name}</span>
                <form action={toggleProduct}>
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="active" value="1" />
                  <button className="text-xs font-semibold text-coral">Voltar a usar</button>
                </form>
              </li>
            ))}
          </ul>
        </details>
      )}

      {(movements ?? []).length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold text-navy">Últimas movimentações</h2>
          <ul className="card divide-y divide-slate-100 py-1 text-sm">
            {(movements ?? []).map((m) => {
              const p = nameOf(m.product_id);
              const d = dateKey(new Date(m.created_at), tz);
              return (
                <li key={m.id} className="flex items-center justify-between gap-3 py-1.5">
                  <span>
                    <span className="text-slate-400">{dayLabel(d)} {timeLabel(m.created_at, tz)} · </span>
                    {p?.name} <span className="text-slate-500">({MOVEMENT_LABEL[m.kind] ?? m.kind}{m.note ? `: ${m.note}` : ""})</span>
                  </span>
                  <span className={`shrink-0 font-medium ${Number(m.qty) >= 0 ? "text-emerald-700" : "text-red-600"}`}>
                    {Number(m.qty) >= 0 ? "+" : "−"}{formatQty(Math.abs(Number(m.qty)), p?.unit ?? "un")}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
