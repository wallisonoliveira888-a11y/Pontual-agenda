import type { Metadata } from "next";
import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { PlanLock } from "@/components/PlanLock";
import { ReminderButton } from "@/components/ReminderButton";
import { confirmVars, renderReminder, renderReturn, returnVars } from "@/lib/messages";
import { remindedAppointments } from "@/lib/reminded";
import { reminderLabel } from "@/lib/reminders";
import { siteUrl } from "@/lib/site";
import { whatsappConfigured } from "@/lib/whatsapp";
import { formatPhone, whatsappLink } from "@/lib/format";
import { addDays, dateKey, dayLabel, daysSince, localToDate, sinceLabel, timeLabel, weekdayName } from "@/lib/time";
import { stopReminders } from "./actions";

export const metadata: Metadata = { title: "Lembretes" };

type Appt = {
  id: string; starts_at: string; services_label: string;
  customers: { name: string; phone: string; no_reminders: boolean } | null;
  professionals: { name: string } | null;
};
type Due = { id: string; name: string; phone: string; last_visit: string };

export default async function Page() {
  const { supabase, business, modules } = await requireBusiness();
  if (!modules.has("reminders")) return <PlanLock module="reminders" title="Lembretes" />;
  if (!business.reminder_enabled && !business.return_enabled) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold text-navy">Lembretes</h1>
        <p className="card text-sm text-slate-600">
          Os lembretes estão desligados. Ligue em <Link href="/painel/ajustes" className="font-semibold text-coral">Ajustes</Link> para lembrar o cliente antes do horário e chamar de volta quem não vem há um tempo.
        </p>
      </div>
    );
  }
  const tz = business.timezone;
  const now = new Date();
  const today = dateKey(now, tz);
  const days = business.return_days ?? 20;
  const [{ data: appts }, { data: due }, site] = await Promise.all([
    business.reminder_enabled
      ? supabase.from("appointments")
          .select("id, starts_at, services_label, customers(name, phone, no_reminders), professionals(name)")
          .eq("business_id", business.id).eq("status", "confirmed")
          .gt("starts_at", now.toISOString()).lt("starts_at", localToDate(addDays(today, 2), "00:00", tz).toISOString())
          .order("starts_at").returns<Appt[]>()
      : Promise.resolve({ data: [] as Appt[] }),
    business.return_enabled
      ? supabase.rpc("return_due", { p_business_id: business.id, p_days: days })
      : Promise.resolve({ data: [] }),
    siteUrl(),
  ]);
  const list = (appts ?? []).filter((a) => a.customers && !a.customers.no_reminders && /^\d{8,}$/.test(a.customers.phone));
  const reminded = await remindedAppointments(supabase, business.reminder_enabled, list.map((a) => a.id));
  const away = (due ?? []) as Due[];
  const auto = whatsappConfigured();
  const minutes = [...(business.reminder_minutes ?? [120])].sort((a, b) => b - a);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-navy">Lembretes</h1>
        <p className="text-sm text-slate-500">
          {auto
            ? "Os lembretes saem sozinhos. Se quiser adiantar algum, toque no botão."
            : "Toque no botão e o seu WhatsApp abre com a mensagem pronta. É só enviar."}
          {" "}<Link href="/painel/ajustes" className="font-semibold text-coral">Mudar em Ajustes</Link>
        </p>
      </div>

      {business.reminder_enabled && (
        <section className="space-y-2">
          <h2 className="font-semibold text-navy">Horários de hoje e amanhã</h2>
          {auto && <p className="hint">Automático: {minutes.map(reminderLabel).join(" e ")}.</p>}
          {list.length === 0 ? (
            <p className="card text-center text-sm text-slate-500">Nenhum horário marcado para lembrar.</p>
          ) : (
            <ul className="card divide-y divide-slate-100 py-1">
              {list.map((a) => {
                const d = dateKey(new Date(a.starts_at), tz);
                return (
                  <li key={a.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{a.customers!.name}</p>
                      <p className="text-xs text-slate-500">
                        <span className="font-semibold text-navy">{d === today ? "Hoje" : "Amanhã"} {timeLabel(a.starts_at, tz)}</span>
                        {" · "}{a.services_label}{a.professionals && <> · com {a.professionals.name}</>}
                      </p>
                    </div>
                    <ReminderButton
                      big kind="appointment" id={a.id} done={reminded.has(a.id)}
                      href={whatsappLink(a.customers!.phone, renderReminder(business.reminder_text, confirmVars({
                        customerName: a.customers!.name, startsAt: a.starts_at, timezone: tz, services: a.services_label,
                        professional: a.professionals?.name ?? "", businessName: business.name, address: business.address, phone: business.phone,
                      })))}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {business.return_enabled && (
        <section className="space-y-2">
          <h2 className="font-semibold text-navy">Não vêm há {days} dias ou mais</h2>
          <p className="hint">Quem não tem horário marcado e ainda não foi chamado desde a última visita.</p>
          {away.length === 0 ? (
            <p className="card text-center text-sm text-slate-500">Ninguém para chamar agora.</p>
          ) : (
            <ul className="card divide-y divide-slate-100 py-1">
              {away.map((c) => {
                const since = daysSince(c.last_visit, tz);
                const key = dateKey(new Date(c.last_visit), tz);
                return (
                  <li key={c.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <Link href={`/painel/clientes/${c.id}`} className="block truncate font-semibold hover:underline">{c.name}</Link>
                      <p className="text-xs text-slate-500">
                        <span className="font-semibold text-amber-700">veio {sinceLabel(since)}</span> ({weekdayName(key, true)}, {dayLabel(key)}) · {formatPhone(c.phone)}
                      </p>
                      <form action={stopReminders}>
                        <input type="hidden" name="id" value={c.id} />
                        <button className="text-xs text-slate-400 hover:text-red-600">Não lembrar mais</button>
                      </form>
                    </div>
                    <ReminderButton
                      big kind="return" id={c.id} done={false}
                      href={whatsappLink(c.phone, renderReturn(business.return_text, returnVars({
                        customerName: c.name, days: since, businessName: business.name, link: `${site}/${business.slug}`, phone: business.phone,
                      })))}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
