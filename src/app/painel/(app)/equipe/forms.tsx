"use client";

import { useActionState, useState } from "react";
import { addBlock, deleteProfessional, saveProfessional } from "./actions";
import type { Professional } from "@/lib/types";
import { WEEKDAY_NAMES } from "@/lib/time";

const DEFAULT_DAY = { open: true, start: "09:00", end: "19:00", break_start: "12:00", break_end: "13:00" };
const ORDER = [1, 2, 3, 4, 5, 6, 0];

export function ProfessionalForm({ professional, canDelete, showCommission, showProductCommission }: { professional?: Professional; canDelete?: boolean; showCommission?: boolean; showProductCommission?: boolean }) {
  const [state, action, pending] = useActionState(saveProfessional, undefined);
  const schedule = professional?.schedule ?? {};
  const [open, setOpen] = useState<Record<number, boolean>>(() =>
    Object.fromEntries(ORDER.map((d) => [d, professional ? !!schedule[d]?.open : d !== 0])),
  );

  return (
    <div className={professional ? "card" : ""}>
      <form action={action} className="space-y-3">
        {professional && <input type="hidden" name="id" value={professional.id} />}
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-48 flex-1">
            <label className="label">Nome</label>
            <input name="name" defaultValue={professional?.name} required className="input" />
          </div>
          {showCommission && (
            <div className="w-28">
              <label className="label">Comissão</label>
              <div className="flex items-center gap-1">
                <input name="commission_percent" inputMode="decimal" defaultValue={String(professional?.commission_percent ?? 0).replace(".", ",")} className="input py-2" />
                <span className="text-sm text-slate-500">%</span>
              </div>
            </div>
          )}
          {showCommission && showProductCommission && (
            <div className="w-28">
              <label className="label">Em produtos</label>
              <div className="flex items-center gap-1">
                <input name="product_commission_percent" inputMode="decimal" defaultValue={String(professional?.product_commission_percent ?? 0).replace(".", ",")} className="input py-2" />
                <span className="text-sm text-slate-500">%</span>
              </div>
            </div>
          )}
          {professional && (
            <label className="flex items-center gap-1.5 pb-3 text-sm text-slate-600">
              <input type="checkbox" name="active" defaultChecked={professional.active} className="h-4 w-4 accent-coral" /> Atendendo
            </label>
          )}
        </div>

        <div className="space-y-2">
          {ORDER.map((d) => {
            const day = schedule[d] ?? (d === 0 ? { ...DEFAULT_DAY, open: false } : DEFAULT_DAY);
            return (
              <div key={d} className="grid grid-cols-[6.5rem_1fr] items-center gap-2 border-t border-slate-100 pt-2 sm:grid-cols-[7rem_1fr]">
                <label className="flex items-center gap-2 text-sm font-medium capitalize">
                  <input
                    type="checkbox" name={`open_${d}`} checked={open[d]} className="h-4 w-4 accent-coral"
                    onChange={(e) => setOpen({ ...open, [d]: e.target.checked })}
                  />
                  {WEEKDAY_NAMES[d]}
                </label>
                {open[d] ? (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                    <input type="time" name={`start_${d}`} defaultValue={day.start ?? "09:00"} className="input w-auto px-2 py-1.5 text-sm" />
                    <span>às</span>
                    <input type="time" name={`end_${d}`} defaultValue={day.end ?? "19:00"} className="input w-auto px-2 py-1.5 text-sm" />
                    <span className="ml-1 text-slate-500">almoço</span>
                    <input type="time" name={`break_start_${d}`} defaultValue={day.break_start ?? ""} className="input w-auto px-2 py-1.5 text-sm" />
                    <span>às</span>
                    <input type="time" name={`break_end_${d}`} defaultValue={day.break_end ?? ""} className="input w-auto px-2 py-1.5 text-sm" />
                  </div>
                ) : (
                  <span className="text-sm text-slate-400">Folga</span>
                )}
              </div>
            );
          })}
          <p className="hint">Para não ter almoço num dia, apague os dois horários do almoço.</p>
        </div>

        <div className="flex items-center gap-3">
          <button className="btn-dark" disabled={pending}>{professional ? "Salvar" : "Adicionar"}</button>
          {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
          {state?.ok && !state.error && <span className="text-sm text-emerald-700">Salvo ✓</span>}
        </div>
      </form>
      {professional && canDelete && (
        <form
          action={deleteProfessional} className="mt-2 text-right"
          onSubmit={(e) => { if (!confirm(`Remover ${professional.name}? Os horários marcados com essa pessoa também serão apagados.`)) e.preventDefault(); }}
        >
          <input type="hidden" name="id" value={professional.id} />
          <button className="text-xs text-slate-400 hover:text-red-600">Remover profissional</button>
        </form>
      )}
    </div>
  );
}

export function BlockForm({ professionals }: { professionals: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(addBlock, undefined);
  const [allDay, setAllDay] = useState(true);
  return (
    <form action={action} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2 sm:col-span-1">
          <label className="label">Profissional</label>
          <select name="professional_id" className="input">
            {professionals.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <label className="label">Motivo (opcional)</label>
          <input name="reason" className="input" placeholder="Ex.: Feriado, médico" />
        </div>
        <div>
          <label className="label">De</label>
          <input type="date" name="date" required className="input" />
        </div>
        <div>
          <label className="label">Até (se for mais de um dia)</label>
          <input type="date" name="date_end" className="input" />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="all_day" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="h-4 w-4 accent-coral" />
        Dia inteiro
      </label>
      {!allDay && (
        <div className="flex items-center gap-2 text-sm">
          <input type="time" name="start" required className="input w-auto" /> às <input type="time" name="end" required className="input w-auto" />
        </div>
      )}
      <div className="flex items-center gap-3">
        <button className="btn-dark" disabled={pending}>Bloquear</button>
        {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
        {state?.ok && !state.error && <span className="text-sm text-emerald-700">Bloqueado ✓</span>}
      </div>
    </form>
  );
}
