"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { renewPlan, saveTemplate, sellPackage, type PkgState } from "./actions";
import { PAYMENT_METHODS } from "@/lib/cash";
import { formatMoney, moneyInputValue } from "@/lib/format";
import type { Segment } from "@/lib/segments";

export type Template = {
  id: string; name: string; kind: "pacote" | "plano"; service_ids: string[]; uses: number | null;
  valid_days: number; price_cents: number; active: boolean;
};

function Feedback({ state, ok = "Salvo ✓" }: { state: PkgState; ok?: string }) {
  if (state?.error) return <span className="text-sm text-red-600">{state.error}</span>;
  if (state?.ok) return <span key={state.ok} className="animate-saved text-sm text-emerald-700">{ok}</span>;
  return null;
}

export function TemplateForm({ template, services, ex }: { template?: Template; services: { id: string; name: string }[]; ex?: Segment["ex"] }) {
  const [state, action, pending] = useActionState(saveTemplate, undefined);
  const [kind, setKind] = useState<"pacote" | "plano">(template?.kind ?? "pacote");
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && !template) ref.current?.reset();
  }, [state, template]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      {template && <input type="hidden" name="id" value={template.id} />}
      <input type="hidden" name="kind" value={kind} />
      <div className="flex rounded-xl border border-slate-300 bg-white p-0.5 text-sm">
        <button type="button" onClick={() => setKind("pacote")} className={`flex-1 rounded-lg px-3 py-1.5 ${kind === "pacote" ? "bg-navy text-white" : "text-slate-600"}`}>Pacote (paga antes)</button>
        <button type="button" onClick={() => setKind("plano")} className={`flex-1 rounded-lg px-3 py-1.5 ${kind === "plano" ? "bg-navy text-white" : "text-slate-600"}`}>Plano mensal</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">Nome</label>
          <input name="name" required maxLength={80} defaultValue={template?.name} className="input" placeholder={`Ex.: ${kind === "plano" ? (ex?.plan ?? "Plano Mensal") : (ex?.pack ?? "4 sessões")}`} />
        </div>
        <div>
          <label className="label">Preço {kind === "plano" ? "por mês" : "do pacote"} (R$)</label>
          <input name="price" inputMode="decimal" required defaultValue={moneyInputValue(template?.price_cents ?? null)} className="input" placeholder="Ex.: 120,00" />
        </div>
        <div>
          <label className="label">Atendimentos {kind === "plano" ? "por mês" : "no pacote"}</label>
          <input name="uses" type="number" min={1} max={100} defaultValue={template?.uses ?? ""} className="input" placeholder={kind === "plano" ? "Vazio = à vontade" : "Ex.: 4"} required={kind === "pacote"} />
        </div>
        {kind === "pacote" ? (
          <div>
            <label className="label">Validade</label>
            <select name="valid_days" defaultValue={template?.valid_days ?? 60} className="input">
              {[30, 45, 60, 90, 120, 180, 365].map((d) => <option key={d} value={d}>{d} dias</option>)}
              {template && ![30, 45, 60, 90, 120, 180, 365].includes(template.valid_days) && <option value={template.valid_days}>{template.valid_days} dias</option>}
            </select>
          </div>
        ) : (
          <p className="hint self-end pb-3">Vale de um dia até a véspera do mesmo dia no mês seguinte. Renova com um toque na ficha do cliente.</p>
        )}
      </div>
      <div>
        <p className="label">Serviços que entram</p>
        <div className="flex flex-wrap gap-2">
          {services.map((s) => (
            <label key={s.id} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm has-[:checked]:border-coral has-[:checked]:bg-coral/5">
              <input type="checkbox" name="service_ids" value={s.id} defaultChecked={template?.service_ids.includes(s.id)} className="accent-coral" /> {s.name}
            </label>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button className="btn-dark" disabled={pending}>{template ? "Salvar" : "Criar"}</button>
        <Feedback state={state} ok={template ? "Salvo ✓" : "Criado ✓"} />
      </div>
    </form>
  );
}

export function SellForm({ customerId, templates, today }: { customerId: string; templates: Template[]; today: string }) {
  const [state, action, pending] = useActionState(sellPackage, undefined);
  const [tplId, setTplId] = useState(templates[0]?.id ?? "");
  const [method, setMethod] = useState("pix");
  const tpl = templates.find((t) => t.id === tplId);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="customer_id" value={customerId} />
      <input type="hidden" name="payment_method" value={method} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label className="label">Pacote ou plano</label>
          <select name="template_id" value={tplId} onChange={(e) => setTplId(e.target.value)} className="input">
            {templates.map((t) => <option key={t.id} value={t.id}>{t.name} · {formatMoney(t.price_cents)}{t.kind === "plano" ? "/mês" : ""}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Começa em</label>
          <input type="date" name="starts_on" defaultValue={today} className="input" />
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label className="label">Valor cobrado (R$)</label>
          <input name="price" key={tplId} inputMode="decimal" defaultValue={moneyInputValue(tpl?.price_cents ?? null)} className="input w-32" />
        </div>
        <div className="flex flex-wrap gap-1 pb-1">
          {PAYMENT_METHODS.map((m) => (
            <button type="button" key={m.value} onClick={() => setMethod(m.value)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium ${method === m.value ? "border-navy bg-navy text-white" : "border-slate-300 bg-white"}`}>
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={pending || !tpl}>Vender</button>
        <Feedback state={state} ok="Vendido ✓" />
      </div>
    </form>
  );
}

export function RenewForm({ id, label }: { id: string; label: string }) {
  const [state, action, pending] = useActionState(renewPlan, undefined);
  const [open, setOpen] = useState(false);
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="btn-ghost px-3 py-1.5 text-xs">🔄 Renovar mês</button>;
  return (
    <form action={action} className="flex flex-wrap items-center gap-1">
      <input type="hidden" name="id" value={id} />
      <span className="text-xs text-slate-500">{label} · pagou com:</span>
      {PAYMENT_METHODS.map((m) => (
        <button key={m.value} name="payment_method" value={m.value} disabled={pending} className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs hover:border-navy">{m.label}</button>
      ))}
      <Feedback state={state} ok="Renovado ✓" />
    </form>
  );
}
