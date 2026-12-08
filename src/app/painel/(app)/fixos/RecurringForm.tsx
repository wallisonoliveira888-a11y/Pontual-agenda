"use client";

import { useActionState, useState } from "react";
import { saveRecurring } from "./actions";
import type { Service } from "@/lib/types";
import { formatDuration } from "@/lib/format";
import { weekday } from "@/lib/time";

export type RecurringInitial = {
  id?: string;
  name: string;
  phone: string;
  professionalId: string;
  serviceIds: string[];
  startDate: string;
  time: string;
  intervalWeeks?: number;
  endDate?: string;
  notes?: string;
  fromAppointment?: string;
};

const FREQS = [
  [1, "Toda semana"],
  [2, "A cada 2 semanas (quinzenal)"],
  [3, "A cada 3 semanas"],
  [4, "A cada 4 semanas (mensal)"],
  [5, "A cada 5 semanas"],
  [6, "A cada 6 semanas"],
  [8, "A cada 8 semanas"],
] as const;

export function RecurringForm(props: {
  services: Service[];
  professionals: { id: string; name: string }[];
  initial?: RecurringInitial;
}) {
  const init = props.initial;
  const [state, action, pending] = useActionState(saveRecurring, undefined);
  const [f, setF] = useState({
    name: init?.name ?? "",
    phone: init?.phone ?? "",
    professionalId: init?.professionalId || props.professionals[0]?.id || "",
    serviceIds: init?.serviceIds ?? [],
    startDate: init?.startDate ?? "",
    time: init?.time ?? "",
    intervalWeeks: init?.intervalWeeks ?? 1,
    endDate: init?.endDate ?? "",
    notes: init?.notes ?? "",
  });
  const set = (patch: Partial<typeof f>) => setF({ ...f, ...patch });

  if (state?.ok && !init?.id) {
    return (
      <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
        Cliente fixo salvo! Os próximos horários já estão reservados na agenda.
      </p>
    );
  }

  return (
    <form action={action} className="space-y-4">
      {init?.id && <input type="hidden" name="id" value={init.id} />}
      {init?.fromAppointment && <input type="hidden" name="from_appointment" value={init.fromAppointment} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">Nome do cliente</label>
          <input name="name" required className="input" value={f.name} onChange={(e) => set({ name: e.target.value })} />
        </div>
        <div>
          <label className="label">WhatsApp (opcional)</label>
          <input name="phone" inputMode="tel" className="input" value={f.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="(41) 99999-9999" />
        </div>
      </div>

      <div>
        <label className="label">Serviços</label>
        <div className="flex flex-wrap gap-2">
          {props.services.map((s) => (
            <label key={s.id} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 px-3 py-1.5 text-sm has-[:checked]:border-navy has-[:checked]:bg-navy has-[:checked]:text-white">
              <input
                type="checkbox" name="service_ids" value={s.id} className="sr-only"
                checked={f.serviceIds.includes(s.id)}
                onChange={(e) => set({ serviceIds: e.target.checked ? [...f.serviceIds, s.id] : f.serviceIds.filter((x) => x !== s.id) })}
              />
              {s.name} · {formatDuration(s.duration_min)}
            </label>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {props.professionals.length > 1 ? (
          <div>
            <label className="label">Profissional</label>
            <select name="professional_id" className="input" value={f.professionalId} onChange={(e) => set({ professionalId: e.target.value })}>
              {props.professionals.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        ) : (
          <input type="hidden" name="professional_id" value={f.professionalId} />
        )}
        <div>
          <label className="label">Frequência</label>
          <select name="interval_weeks" className="input" value={f.intervalWeeks} onChange={(e) => set({ intervalWeeks: Number(e.target.value) })}>
            {FREQS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Primeira data</label>
          <input type="date" name="start_date" required className="input" value={f.startDate} onChange={(e) => set({ startDate: e.target.value })} />
          {f.startDate && <p className="hint mt-1">Repete {["aos domingos", "às segundas", "às terças", "às quartas", "às quintas", "às sextas", "aos sábados"][weekday(f.startDate)]}.</p>}
        </div>
        <div>
          <label className="label">Horário</label>
          <input type="time" name="time" required className="input" value={f.time} onChange={(e) => set({ time: e.target.value })} />
        </div>
        <div>
          <label className="label">Até (opcional)</label>
          <input type="date" name="end_date" className="input" value={f.endDate} onChange={(e) => set({ endDate: e.target.value })} />
          <p className="hint mt-1">Deixe em branco para repetir sem data para acabar.</p>
        </div>
        <div>
          <label className="label">Observação (opcional)</label>
          <input name="notes" className="input" value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
        </div>
      </div>

      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      {state?.ok && init?.id && <p className="text-sm text-emerald-700">Salvo ✓ Os próximos horários foram atualizados.</p>}
      <button className="btn-primary" disabled={pending}>{pending ? "Salvando..." : init?.id ? "Salvar alterações" : "Salvar cliente fixo"}</button>
    </form>
  );
}
