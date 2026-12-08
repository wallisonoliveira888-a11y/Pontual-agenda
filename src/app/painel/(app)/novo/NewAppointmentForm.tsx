"use client";

import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import { createOwnerAppointment, ownerSlots } from "./actions";
import type { Combo, Service } from "@/lib/types";
import { summarize } from "@/lib/slots";
import { formatDuration, formatMoney } from "@/lib/format";

export function NewAppointmentForm(props: {
  services: Service[];
  combos: Combo[];
  professionals: { id: string; name: string }[];
  initialDate: string;
  initialName?: string;
  initialPhone?: string;
}) {
  const [state, action, pending] = useActionState(createOwnerAppointment, undefined);
  const [selected, setSelected] = useState<string[]>([]);
  const [professionalId, setProfessionalId] = useState(props.professionals[0]?.id ?? "");
  const [date, setDate] = useState(props.initialDate);
  const [time, setTime] = useState("");
  const [client, setClient] = useState({ name: props.initialName ?? "", phone: props.initialPhone ?? "", notes: "" });
  const [slots, setSlots] = useState<string[] | null>(null);
  const [loading, startLoading] = useTransition();

  const chosen = props.services.filter((s) => selected.includes(s.id));
  const summary = chosen.length ? summarize(chosen, props.combos) : null;

  useEffect(() => {
    if (!selected.length || !professionalId || !date) return;
    startLoading(async () => {
      setSlots(await ownerSlots(date, selected, professionalId));
    });
  }, [selected, professionalId, date]);

  return (
    <form action={action} className="space-y-4">
      <section className="card space-y-3">
        <h2 className="font-semibold text-navy">Cliente</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Nome</label>
            <input name="name" required className="input" value={client.name} onChange={(e) => setClient({ ...client, name: e.target.value })} />
          </div>
          <div>
            <label className="label">WhatsApp (opcional)</label>
            <input name="phone" inputMode="tel" className="input" placeholder="(41) 99999-9999" value={client.phone} onChange={(e) => setClient({ ...client, phone: e.target.value })} />
          </div>
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold text-navy">Serviços</h2>
        <div className="flex flex-wrap gap-2">
          {props.services.map((s) => (
            <label key={s.id} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 px-3 py-1.5 text-sm has-[:checked]:border-navy has-[:checked]:bg-navy has-[:checked]:text-white">
              <input
                type="checkbox" name="service_ids" value={s.id} className="sr-only"
                checked={selected.includes(s.id)}
                onChange={(e) => { setTime(""); setSelected(e.target.checked ? [...selected, s.id] : selected.filter((x) => x !== s.id)); }}
              />
              {s.name} · {formatDuration(s.duration_min)}
            </label>
          ))}
        </div>
        {summary && (
          <p className="text-sm text-slate-600">
            Total: <b>{formatDuration(summary.duration)}</b>
            {summary.price !== null && <> · <b>{formatMoney(summary.price)}</b></>}
          </p>
        )}
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold text-navy">Quando</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {props.professionals.length > 1 ? (
            <div>
              <label className="label">Profissional</label>
              <select name="professional_id" value={professionalId} onChange={(e) => { setTime(""); setProfessionalId(e.target.value); }} className="input">
                {props.professionals.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
          ) : (
            <input type="hidden" name="professional_id" value={professionalId} />
          )}
          <div>
            <label className="label">Data</label>
            <input type="date" name="date" value={date} onChange={(e) => { setTime(""); setDate(e.target.value); }} required className="input" />
          </div>
        </div>

        {!selected.length ? (
          <p className="text-sm text-slate-500">Escolha os serviços para ver os horários livres.</p>
        ) : loading || slots === null ? (
          <p className="text-sm text-slate-500">Buscando horários...</p>
        ) : (
          <div>
            <p className="label">Horários livres</p>
            {slots.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhum horário livre nesse dia. Você pode digitar um horário abaixo para encaixar.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {slots.map((t) => (
                  <button
                    type="button" key={t} onClick={() => setTime(t)}
                    className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${time === t ? "border-coral bg-coral text-white" : "border-slate-300 bg-white hover:border-navy"}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="max-w-48">
          <label className="label">Horário</label>
          <input type="time" name="time" value={time} onChange={(e) => setTime(e.target.value)} required className="input" />
        </div>
      </section>

      <section className="card space-y-3">
        <label className="label">Observação (opcional)</label>
        <input name="notes" className="input" placeholder="Ex.: prefere máquina 2 nas laterais" value={client.notes} onChange={(e) => setClient({ ...client, notes: e.target.value })} />
      </section>

      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      {state?.conflict && (
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="force" className="h-4 w-4 accent-coral" /> Encaixar mesmo assim
        </label>
      )}
      <div className="flex gap-3 pb-6">
        <button className="btn-primary px-6" disabled={pending}>{pending ? "Salvando..." : "Marcar horário"}</button>
        <Link href={`/painel?d=${date}`} className="btn-ghost">Cancelar</Link>
      </div>
    </form>
  );
}
