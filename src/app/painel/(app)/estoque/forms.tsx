"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { addEntry, adjustStock, saveProduct, setMaterial, type StockState } from "./actions";
import { UNITS, costInputValue, unitShort, type Product } from "@/lib/stock";
import { moneyInputValue } from "@/lib/format";
import type { Segment } from "@/lib/segments";

function Feedback({ state, ok = "Salvo ✓" }: { state: StockState; ok?: string }) {
  if (state?.error) return <span className="text-sm text-red-600">{state.error}</span>;
  if (state?.ok) return <span key={state.ok} className="animate-saved text-sm text-emerald-700">{ok}</span>;
  return null;
}

export function ProductForm({ product, sales, ex }: { product?: Product; sales?: boolean; ex?: Segment["ex"] }) {
  const [state, action, pending] = useActionState(saveProduct, undefined);
  const [unit, setUnit] = useState<string>(product?.unit ?? "un");
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && !product) ref.current?.reset();
  }, [state, product]);
  const u = unitShort(unit);
  return (
    <form ref={ref} action={action} className="space-y-3">
      {product && <input type="hidden" name="id" value={product.id} />}
      <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
        <div>
          <label className="label">Nome</label>
          <input name="name" required maxLength={80} defaultValue={product?.name} className="input" placeholder={`Ex.: ${ex?.product ?? "Produto A, Produto B"}`} />
        </div>
        <div>
          <label className="label">Conta por</label>
          <select name="unit" value={unit} onChange={(e) => setUnit(e.target.value)} className="input">
            {UNITS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
          </select>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {!product && (
          <>
            <div>
              <label className="label">Quanto tem agora ({u})</label>
              <input name="qty" inputMode="decimal" className="input" placeholder={unit === "un" ? "Ex.: 6" : "Ex.: 500"} />
            </div>
            <div>
              <label className="label">Quanto pagou por isso (R$)</label>
              <input name="paid" inputMode="decimal" className="input" placeholder="Opcional" />
            </div>
          </>
        )}
        {product && (
          <div>
            <label className="label">Custo por {unit === "un" ? "unidade" : u} (R$)</label>
            <input name="unit_cost" inputMode="decimal" defaultValue={costInputValue(Number(product.unit_cost_cents))} className="input" />
          </div>
        )}
        <div>
          <label className="label">Avisar quando tiver só ({u})</label>
          <input name="min_qty" inputMode="decimal" defaultValue={product ? String(Number(product.min_qty)).replace(".", ",") : ""} className="input" placeholder="Ex.: 2" />
        </div>
      </div>
      {sales && (
        <div className="flex flex-wrap items-end gap-3 rounded-xl bg-paper p-3">
          <label className="flex items-center gap-2 pb-2.5 text-sm font-medium">
            <input type="checkbox" name="for_sale" defaultChecked={product?.for_sale ?? false} className="h-4 w-4 accent-coral" /> Vendo para clientes
          </label>
          <div>
            <label className="label">Preço de venda (R$)</label>
            <input name="sale_price" inputMode="decimal" defaultValue={moneyInputValue(product?.sale_price_cents ?? null)} className="input w-32" placeholder="Ex.: 45,00" />
          </div>
          <input type="hidden" name="sales_fields" value="1" />
        </div>
      )}
      {!product && <p className="hint">Dica: produto em frasco (shampoo, óleo) é melhor contar em ml; assim a ficha de consumo desconta só o que cada serviço usa.</p>}
      <div className="flex items-center gap-3">
        <button className="btn-dark" disabled={pending}>{product ? "Salvar" : "Cadastrar"}</button>
        <Feedback state={state} ok={product ? "Salvo ✓" : "Cadastrado ✓"} />
      </div>
    </form>
  );
}

export function EntryForm({ product }: { product: Product }) {
  const [state, action, pending] = useActionState(addEntry, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={product.id} />
      <div>
        <label className="label">Chegou ({unitShort(product.unit)})</label>
        <input name="qty" inputMode="decimal" required className="input w-28 py-2" />
      </div>
      <div>
        <label className="label">Pagou (R$)</label>
        <input name="paid" inputMode="decimal" className="input w-28 py-2" placeholder="Opcional" />
      </div>
      <button className="btn-dark px-3 py-2" disabled={pending}>+ Entrada</button>
      <Feedback state={state} />
    </form>
  );
}

export function AdjustForm({ product }: { product: Product }) {
  const [state, action, pending] = useActionState(adjustStock, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={product.id} />
      <div>
        <label className="label">Contei e tem ({unitShort(product.unit)})</label>
        <input name="counted" inputMode="decimal" required className="input w-28 py-2" />
      </div>
      <div className="min-w-32 flex-1">
        <label className="label">Motivo</label>
        <input name="note" maxLength={120} className="input py-2" placeholder="Opcional (ex.: quebrou)" />
      </div>
      <button className="btn-ghost px-3 py-2" disabled={pending}>Ajustar</button>
      <Feedback state={state} />
    </form>
  );
}

export function MaterialForm({ serviceId, products, current }: {
  serviceId: string;
  products: Pick<Product, "id" | "name" | "unit">[];
  current?: { product_id: string; qty: number };
}) {
  const [state, action, pending] = useActionState(setMaterial, undefined);
  const [productId, setProductId] = useState(current?.product_id ?? "");
  const unit = products.find((p) => p.id === productId)?.unit ?? "un";
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="service_id" value={serviceId} />
      {current ? (
        <>
          <input type="hidden" name="product_id" value={current.product_id} />
          <span className="min-w-32 flex-1 text-sm">{products.find((p) => p.id === current.product_id)?.name}</span>
        </>
      ) : (
        <select name="product_id" value={productId} onChange={(e) => setProductId(e.target.value)} className="input min-w-40 flex-1 py-2 text-sm">
          <option value="">Escolha o material</option>
          {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      )}
      <input name="qty" inputMode="decimal" required defaultValue={current ? String(Number(current.qty)).replace(".", ",") : ""} className="input w-20 py-2 text-sm" placeholder="Qtd." />
      <span className="w-6 text-sm text-slate-500">{unitShort(unit)}</span>
      <button className="btn-ghost px-3 py-1.5 text-xs" disabled={pending}>{current ? "Salvar" : "Adicionar"}</button>
      {current && (
        <button name="remove" value="1" formNoValidate className="text-xs text-slate-400 hover:text-red-600" disabled={pending}>Tirar</button>
      )}
      <Feedback state={state} />
    </form>
  );
}
