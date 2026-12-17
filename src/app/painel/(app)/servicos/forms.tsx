"use client";

import { useActionState, useEffect, useRef } from "react";
import { deleteCombo, deleteService, saveCombo, saveService } from "./actions";
import { formatDuration, moneyInputValue } from "@/lib/format";
import type { Combo, Service } from "@/lib/types";
import type { Segment } from "@/lib/segments";

const DURATIONS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 75, 90, 105, 120, 150, 180, 240];

function DurationSelect({ value }: { value?: number }) {
  const options = value && !DURATIONS.includes(value) ? [...DURATIONS, value].sort((a, b) => a - b) : DURATIONS;
  return (
    <select name="duration_min" defaultValue={value ?? 30} className="input">
      {options.map((d) => <option key={d} value={d}>{formatDuration(d)}</option>)}
    </select>
  );
}

function Saved({ ok }: { ok?: number }) {
  if (!ok) return null;
  return <span key={ok} className="animate-saved text-sm text-emerald-700">Salvo ✓</span>;
}

export function ServiceForm({ service, ex }: { service?: Service; ex?: Segment["ex"] }) {
  const [state, action, pending] = useActionState(saveService, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && !service) formRef.current?.reset();
  }, [state, service]);

  return (
    <div className={service ? `card ${service.active ? "" : "opacity-70"}` : ""}>
      <form ref={formRef} action={action} className="grid grid-cols-2 gap-3 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
        {service && <input type="hidden" name="id" value={service.id} />}
        <div className="col-span-2 sm:col-span-1">
          <label className="label">Serviço</label>
          <input name="name" defaultValue={service?.name} required className="input" placeholder={`Ex.: ${ex?.service ?? "Corte infantil"}`} />
        </div>
        <div>
          <label className="label">Tempo</label>
          <DurationSelect value={service?.duration_min} />
        </div>
        <div>
          <label className="label">Preço (R$)</label>
          <input
            name="price" inputMode="decimal" defaultValue={moneyInputValue(service?.price_cents ?? null)}
            placeholder="Ex.: 35,00" className={`input ${service && service.price_cents === null ? "border-amber-400 bg-amber-50" : ""}`}
          />
        </div>
        <div className="col-span-2 flex items-center gap-3 sm:col-span-1">
          {service && (
            <label className="flex items-center gap-1.5 text-sm text-slate-600">
              <input type="checkbox" name="active" defaultChecked={service.active} className="h-4 w-4 accent-coral" /> Ativo
            </label>
          )}
          <button className="btn-dark" disabled={pending}>{service ? "Salvar" : "Adicionar"}</button>
        </div>
      </form>
      <div className="mt-2 flex items-center justify-between">
        <div>
          {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
          <Saved ok={state?.ok} />
        </div>
        {service && (
          <form action={deleteService} onSubmit={(e) => { if (!confirm(`Excluir o serviço "${service.name}"?`)) e.preventDefault(); }}>
            <input type="hidden" name="id" value={service.id} />
            <button className="text-xs text-slate-400 hover:text-red-600">Excluir</button>
          </form>
        )}
      </div>
    </div>
  );
}

export function ComboForm({ combo, services }: { combo?: Combo; services: Service[] }) {
  const [state, action, pending] = useActionState(saveCombo, undefined);
  const selected = new Set(combo?.combo_services.map((c) => c.service_id));
  return (
    <div className={combo ? "card" : ""}>
      <form action={action} className="space-y-3">
        {combo && <input type="hidden" name="id" value={combo.id} />}
        <div>
          <label className="label">Serviços da combinação</label>
          <div className="flex flex-wrap gap-2">
            {services.map((s) => (
              <label key={s.id} className="flex items-center gap-1.5 rounded-full border border-slate-300 px-3 py-1.5 text-sm has-[:checked]:border-navy has-[:checked]:bg-navy has-[:checked]:text-white">
                <input type="checkbox" name="service_ids" value={s.id} defaultChecked={selected.has(s.id)} className="sr-only" />
                {s.name}
              </label>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div>
            <label className="label">Tempo total</label>
            <DurationSelect value={combo?.duration_min ?? 45} />
          </div>
          <div>
            <label className="label">Preço (R$)</label>
            <input name="price" inputMode="decimal" defaultValue={moneyInputValue(combo?.price_cents ?? null)} placeholder="Ex.: 60,00" className="input" />
          </div>
          <div className="col-span-2 flex items-center gap-3 sm:col-span-1">
            {combo && (
              <label className="flex items-center gap-1.5 text-sm text-slate-600">
                <input type="checkbox" name="active" defaultChecked={combo.active} className="h-4 w-4 accent-coral" /> Ativo
              </label>
            )}
            <button className="btn-dark" disabled={pending}>{combo ? "Salvar" : "Criar"}</button>
          </div>
        </div>
      </form>
      <div className="mt-2 flex items-center justify-between">
        <div>
          {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
          <Saved ok={state?.ok} />
        </div>
        {combo && (
          <form action={deleteCombo} onSubmit={(e) => { if (!confirm("Excluir esta combinação?")) e.preventDefault(); }}>
            <input type="hidden" name="id" value={combo.id} />
            <button className="text-xs text-slate-400 hover:text-red-600">Excluir</button>
          </form>
        )}
      </div>
    </div>
  );
}
