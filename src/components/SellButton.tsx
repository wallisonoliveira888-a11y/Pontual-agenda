"use client";

import { useActionState, useState } from "react";
import { addSale } from "@/app/painel/(app)/actions";
import { formatMoney } from "@/lib/format";

export type SaleProduct = { id: string; name: string; sale_price_cents: number; stock_qty: number };

/** Botão "Produto" na agenda: vende um produto junto com o atendimento. */
export function SellButton({ appointmentId, products }: { appointmentId: string; products: SaleProduct[] }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(addSale, undefined);
  if (!open) {
    return <button type="button" className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setOpen(true)}>🛍 Produto</button>;
  }
  return (
    <form action={action} key={state?.ok} className="w-full space-y-2 rounded-xl border border-slate-200 bg-paper p-3">
      <input type="hidden" name="appointment_id" value={appointmentId} />
      <p className="text-sm font-medium">Vender produto</p>
      <div className="flex flex-wrap items-center gap-2">
        <select name="product_id" required className="input min-w-44 flex-1 py-1.5 text-sm" defaultValue="">
          <option value="" disabled>Escolha o produto</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {formatMoney(p.sale_price_cents)}{Number(p.stock_qty) <= 0 ? " (sem estoque)" : ""}
            </option>
          ))}
        </select>
        <input name="qty" type="number" min={1} max={999} defaultValue={1} className="input w-16 py-1.5 text-sm" aria-label="Quantidade" />
        <button className="btn-dark px-3 py-1.5 text-xs" disabled={pending}>Adicionar</button>
        <button type="button" className="text-xs text-slate-500" onClick={() => setOpen(false)}>Fechar</button>
      </div>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="animate-saved text-sm text-emerald-700">Adicionado ✓ (já somou no valor)</p>}
    </form>
  );
}
