import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBusiness } from "@/lib/owner";
import { dateKey, dayLabel, daysSince, sinceLabel, timeLabel, weekdayName } from "@/lib/time";
import { formatMoney, formatPhone, whatsappLink } from "@/lib/format";
import { paymentLabel, revenueOf } from "@/lib/cash";
import { CustomerForm } from "./CustomerForm";

export const metadata: Metadata = { title: "Ficha do cliente" };

type Appt = {
  id: string; professional_id: string; starts_at: string; status: string; services_label: string;
  price_cents: number | null; paid_cents: number | null; payment_method: string | null; recurring_id: string | null;
};
const STATUS: Record<string, string> = {
  pending: "Aguardando", confirmed: "Marcado", done: "Veio", no_show: "Faltou", cancelled: "Cancelado",
};

export default async function Page({ params }: PageProps<"/painel/clientes/[id]">) {
  const { supabase, business } = await requireBusiness();
  const tz = business.timezone;
  const { id } = await params;
  const [{ data: c }, { data: appts }, { data: profs }] = await Promise.all([
    supabase.from("customers").select("*").eq("id", id).eq("business_id", business.id).maybeSingle(),
    supabase.from("appointments")
      .select("id, professional_id, starts_at, status, services_label, price_cents, paid_cents, payment_method, recurring_id")
      .eq("customer_id", id).eq("business_id", business.id).order("starts_at", { ascending: false }).limit(200).returns<Appt[]>(),
    supabase.from("professionals").select("id, name").eq("business_id", business.id),
  ]);
  if (!c) notFound();

  const list = appts ?? [];
  const done = list.filter((a) => a.status === "done");
  const total = done.reduce((t, a) => t + revenueOf(a), 0);
  const noShows = list.filter((a) => a.status === "no_show").length;
  const last = done[0];
  const sinceLast = last ? daysSince(last.starts_at, tz) : null;
  const upcoming = list.filter((a) => (a.status === "confirmed" || a.status === "pending") && new Date(a.starts_at) > new Date()).reverse();
  const hasPhone = /^\d{8,}$/.test(c.phone);
  const profName = (pid: string) => profs?.find((p) => p.id === pid)?.name ?? "";
  // Serviço mais pedido
  const counts = new Map<string, number>();
  done.forEach((a) => counts.set(a.services_label, (counts.get(a.services_label) ?? 0) + 1));
  const favorite = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  // Intervalo médio entre visitas
  const gaps = done.slice(0, -1).map((a, i) => (new Date(a.starts_at).getTime() - new Date(done[i + 1].starts_at).getTime()) / 86400000);
  const avgGap = gaps.length ? Math.round(gaps.reduce((t, g) => t + g, 0) / gaps.length) : null;

  return (
    <div className="space-y-5">
      <div>
        <Link href="/painel/clientes" className="text-sm text-slate-500 hover:text-navy">‹ Clientes</Link>
        <h1 className="mt-1 text-xl font-bold text-navy">{c.name}</h1>
        <div className="mt-2 flex flex-wrap gap-2">
          {hasPhone && <a href={whatsappLink(c.phone)} target="_blank" className="btn-ghost px-3 py-1.5 text-xs">WhatsApp {formatPhone(c.phone)}</a>}
          <Link href={`/painel/novo?nome=${encodeURIComponent(c.name)}&tel=${hasPhone ? c.phone : ""}`} className="btn-primary px-3 py-1.5 text-xs">+ Marcar horário</Link>
          <Link href={`/painel/fixos?${new URLSearchParams({ nome: c.name, tel: hasPhone ? c.phone : "" })}#novo`} className="btn-ghost px-3 py-1.5 text-xs">🔁 Tornar fixo</Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="card p-3"><p className="text-xl font-bold text-navy">{done.length}</p><p className="hint">visitas</p></div>
        <div className="card p-3"><p className="text-xl font-bold text-emerald-700">{formatMoney(total) || "R$ 0,00"}</p><p className="hint">gastou no total</p></div>
        <div className="card p-3"><p className="text-xl font-bold text-navy">{sinceLast === null ? "-" : sinceLabel(sinceLast)}</p><p className="hint">última visita</p></div>
        <div className="card p-3"><p className={`text-xl font-bold ${noShows ? "text-red-600" : "text-navy"}`}>{noShows}</p><p className="hint">faltas</p></div>
      </div>
      {(favorite || avgGap) && (
        <p className="text-sm text-slate-600">
          {favorite && <>Costuma fazer <b>{favorite}</b>. </>}
          {avgGap && <>Volta em média a cada <b>{avgGap} dias</b>.</>}
        </p>
      )}

      {upcoming.length > 0 && (
        <section className="card">
          <h2 className="mb-2 font-semibold text-navy">Próximos horários</h2>
          <ul className="space-y-1 text-sm">
            {upcoming.slice(0, 5).map((a) => {
              const d = dateKey(new Date(a.starts_at), tz);
              return (
                <li key={a.id}>
                  <Link href={`/painel?d=${d}`} className="hover:underline">
                    {weekdayName(d, true)} {dayLabel(d)} às {timeLabel(a.starts_at, tz)} · {a.services_label}{a.recurring_id && " 🔁"}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="card">
        <h2 className="mb-3 font-semibold text-navy">Ficha</h2>
        <CustomerForm id={c.id} name={c.name} phone={hasPhone ? c.phone : ""} notes={c.notes ?? ""} birthday={c.birthday ?? ""} />
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold text-navy">Histórico</h2>
        {list.filter((a) => new Date(a.starts_at) <= new Date()).length === 0 ? (
          <p className="card text-center text-sm text-slate-500">Ainda sem atendimentos.</p>
        ) : (
          <ul className="card divide-y divide-slate-100 py-1 text-sm">
            {list.filter((a) => new Date(a.starts_at) <= new Date()).map((a) => {
              const d = dateKey(new Date(a.starts_at), tz);
              return (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2">
                  <span>
                    <span className="text-slate-500">{dayLabel(d)} {d.slice(0, 4)}</span> · {a.services_label}
                    {profs && profs.length > 1 && <span className="text-slate-400"> · {profName(a.professional_id)}</span>}
                  </span>
                  <span className="shrink-0 text-right">
                    {a.status === "done" ? (
                      <><b>{formatMoney(revenueOf(a)) || "R$ 0,00"}</b><br /><span className="text-xs text-slate-400">{paymentLabel(a.payment_method)}</span></>
                    ) : (
                      <span className={`text-xs ${a.status === "no_show" ? "text-red-600" : "text-slate-400"}`}>{STATUS[a.status]}</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
