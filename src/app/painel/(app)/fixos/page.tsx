import type { Metadata } from "next";
import { requireBusiness } from "@/lib/owner";
import type { Professional, Service } from "@/lib/types";
import { dateKey, dayLabel, timeLabel, weekdayName } from "@/lib/time";
import { formatPhone } from "@/lib/format";
import { RecurringForm, type RecurringInitial } from "./RecurringForm";
import { endRecurring, setOccurrence } from "./actions";

export const metadata: Metadata = { title: "Clientes fixos" };

type Rec = {
  id: string;
  professional_id: string;
  service_ids: string[];
  start_date: string;
  start_time: string;
  interval_weeks: number;
  end_date: string | null;
  notes: string | null;
  customers: { name: string; phone: string } | null;
};
type Occ = { id: string; recurring_id: string; starts_at: string; status: string };

const FREQ: Record<number, string> = {
  1: "toda semana",
  2: "a cada 2 semanas",
  3: "a cada 3 semanas",
  4: "a cada 4 semanas",
  5: "a cada 5 semanas",
  6: "a cada 6 semanas",
  8: "a cada 8 semanas",
};

export default async function Page({ searchParams }: PageProps<"/painel/fixos">) {
  const { supabase, business } = await requireBusiness();
  const tz = business.timezone;
  const sp = await searchParams;
  const [{ data: recs }, { data: services }, { data: professionals }] = await Promise.all([
    // A lista espera a reserva automática; o resto carrega ao mesmo tempo
    supabase.rpc("ensure_recurring").then(() => supabase.from("recurring_bookings").select("*, customers(name, phone)").eq("business_id", business.id).eq("active", true).order("start_time").returns<Rec[]>()),
    supabase.from("services").select("*").eq("business_id", business.id).eq("active", true).order("sort").returns<Service[]>(),
    supabase.from("professionals").select("*").eq("business_id", business.id).eq("active", true).order("sort").returns<Professional[]>(),
  ]);
  const list = recs ?? [];
  const { data: occs } = list.length
    ? await supabase
        .from("appointments").select("id, recurring_id, starts_at, status")
        .in("recurring_id", list.map((r) => r.id))
        .gte("starts_at", new Date().toISOString())
        .order("starts_at").returns<Occ[]>()
    : { data: [] as Occ[] };

  // Pré-preenchido a partir de um horário da agenda ("Tornar fixo")
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  let initial: RecurringInitial | undefined;
  if (str("nome")) {
    const appt = /^[0-9a-f-]{36}$/.test(str("appt")) ? str("appt") : "";
    const { data: items } = appt
      ? await supabase.from("appointment_services").select("service_id").eq("appointment_id", appt)
      : { data: [] as { service_id: string | null }[] };
    initial = {
      name: str("nome"), phone: str("tel"), professionalId: str("prof"), startDate: str("data"), time: str("hora"),
      serviceIds: (items ?? []).map((i) => i.service_id).filter(Boolean) as string[], fromAppointment: appt || undefined,
    };
  }
  const svcName = (ids: string[]) => (services ?? []).filter((s) => ids.includes(s.id)).map((s) => s.name).join(" + ") || "Serviço removido";
  const profs = (professionals ?? []).map((p) => ({ id: p.id, name: p.name }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy">Clientes fixos</h1>
        <p className="text-sm text-slate-500">
          Clientes que vêm sempre no mesmo dia e horário. O sistema reserva os próximos horários sozinho, e ninguém
          consegue marcar por cima pelo link.
        </p>
      </div>

      <details id="novo" className="card" open={!!initial || list.length === 0}>
        <summary className="cursor-pointer font-semibold text-coral">+ Novo cliente fixo</summary>
        <div className="mt-4">
          <RecurringForm services={services ?? []} professionals={profs} initial={initial} />
        </div>
      </details>

      {list.length === 0 ? (
        <p className="text-center text-sm text-slate-500">Nenhum cliente fixo ainda.</p>
      ) : (
        <ul className="space-y-3">
          {list.map((r) => {
            const next = (occs ?? []).filter((o) => o.recurring_id === r.id).slice(0, 4);
            const phone = r.customers?.phone ?? "";
            return (
              <li key={r.id} className="card space-y-3">
                <div>
                  <p className="font-semibold">{r.customers?.name}</p>
                  <p className="text-sm text-slate-600">
                    <span className="inline-block first-letter:uppercase">{weekdayName(r.start_date)}</span>, {FREQ[r.interval_weeks] ?? `a cada ${r.interval_weeks} semanas`}, às {r.start_time.slice(0, 5)}
                    {" · "}{svcName(r.service_ids)}
                    {profs.length > 1 && <> · com {profs.find((p) => p.id === r.professional_id)?.name}</>}
                  </p>
                  {/^\d{8,}$/.test(phone) && <p className="text-sm text-slate-500">{formatPhone(phone)}</p>}
                  {r.end_date && <p className="text-sm text-slate-500">Até {dayLabel(r.end_date)}</p>}
                  {r.notes && <p className="text-sm italic text-slate-500">“{r.notes}”</p>}
                </div>

                {next.length > 0 && (
                  <div>
                    <p className="label">Próximas datas</p>
                    <ul className="flex flex-wrap gap-2">
                      {next.map((o) => {
                        const d = dateKey(new Date(o.starts_at), tz);
                        const skipped = o.status === "cancelled";
                        return (
                          <li key={o.id} className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-sm ${skipped ? "border-slate-200 bg-slate-50 text-slate-400 line-through" : "border-slate-200"}`}>
                            <span>{weekdayName(d, true)} {dayLabel(d)} {timeLabel(o.starts_at, tz)}</span>
                            {(o.status === "confirmed" || skipped) && (
                              <form action={setOccurrence}>
                                <input type="hidden" name="id" value={o.id} />
                                <input type="hidden" name="status" value={skipped ? "confirmed" : "cancelled"} />
                                <button className="text-xs font-medium text-coral no-underline hover:underline">{skipped ? "Voltar" : "Pular"}</button>
                              </form>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
                  <details className="w-full">
                    <summary className="cursor-pointer text-sm font-medium text-navy">Editar</summary>
                    <div className="mt-3">
                      <RecurringForm
                        services={services ?? []} professionals={profs}
                        initial={{
                          id: r.id, name: r.customers?.name ?? "", phone: /^\d{8,}$/.test(phone) ? phone : "",
                          professionalId: r.professional_id, serviceIds: r.service_ids,
                          startDate: next.find((o) => o.status !== "cancelled") ? dateKey(new Date(next.find((o) => o.status !== "cancelled")!.starts_at), tz) : r.start_date,
                          time: r.start_time.slice(0, 5), intervalWeeks: r.interval_weeks, endDate: r.end_date ?? "", notes: r.notes ?? "",
                        }}
                      />
                    </div>
                  </details>
                  <form action={endRecurring}>
                    <input type="hidden" name="id" value={r.id} />
                    <button className="text-xs text-slate-400 hover:text-red-600">Encerrar (tira os próximos horários da agenda)</button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
