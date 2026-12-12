import type { Metadata } from "next";
import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { PlanLock } from "@/components/PlanLock";
import { dateKey, dayLabel, localToDate, timeLabel, weekdayName } from "@/lib/time";
import { formatMoney } from "@/lib/format";
import { revenueOf } from "@/lib/cash";
import { periodRange, readPeriod } from "@/lib/period";

export const metadata: Metadata = { title: "Comissões" };

type Row = {
  id: string; professional_id: string; starts_at: string; services_label: string;
  price_cents: number | null; paid_cents: number | null; commission_cents: number | null;
  customers: { name: string } | null;
};

export default async function Page({ searchParams }: PageProps<"/painel/comissoes">) {
  const { supabase, business, modules } = await requireBusiness();
  if (!modules.has("commissions")) return <PlanLock module="commissions" title="Comissões" />;
  const tz = business.timezone;
  const today = dateKey(new Date(), tz);
  const { day, period } = readPeriod(await searchParams, today, "mes");
  const { from, to, title, prev, next } = periodRange(day, period, today);
  const q = (d: string, p = period) => `/painel/comissoes?d=${d}&p=${p}`;

  if (!business.commissions_enabled) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold text-navy">Comissões</h1>
        <p className="card text-sm text-slate-600">
          A comissão dos profissionais está desligada. Para usar, ligue em{" "}
          <Link href="/painel/ajustes" className="font-semibold text-coral">Ajustes</Link> e depois coloque a porcentagem de cada um em{" "}
          <Link href="/painel/equipe" className="font-semibold text-coral">Equipe</Link>.
        </p>
      </div>
    );
  }

  const [{ data }, { data: profs }] = await Promise.all([
    supabase.from("appointments")
      .select("id, professional_id, starts_at, services_label, price_cents, paid_cents, commission_cents, customers(name)")
      .eq("business_id", business.id).eq("status", "done")
      .gte("starts_at", localToDate(from, "00:00", tz).toISOString())
      .lt("starts_at", localToDate(to, "00:00", tz).toISOString())
      .order("starts_at").returns<Row[]>(),
    supabase.from("professionals").select("id, name, active, commission_percent").eq("business_id", business.id).order("sort"),
  ]);
  const rows = data ?? [];
  const list = (profs ?? []).map((p) => {
    const mine = rows.filter((a) => a.professional_id === p.id);
    return {
      ...p,
      rows: mine,
      revenue: mine.reduce((t, a) => t + revenueOf(a), 0),
      commission: mine.reduce((t, a) => t + (a.commission_cents ?? 0), 0),
    };
  }).filter((p) => p.active || p.rows.length > 0);
  const total = list.reduce((t, p) => t + p.commission, 0);

  return (
    <div className="space-y-5">
      <div>
        <Link href="/painel/caixa" className="text-sm text-slate-500 hover:text-navy">‹ Caixa</Link>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold text-navy">Comissões</h1>
          <div className="flex rounded-xl border border-slate-300 bg-white p-0.5 text-sm">
            {(["dia", "semana", "mes"] as const).map((p) => (
              <Link key={p} href={q(day, p)} className={`rounded-lg px-3 py-1.5 ${period === p ? "bg-navy text-white" : "text-slate-600"}`}>
                {p === "dia" ? "Dia" : p === "semana" ? "Semana" : "Mês"}
              </Link>
            ))}
          </div>
        </div>
        <p className="text-sm text-slate-500 first-letter:uppercase">{title}</p>
      </div>
      <div className="flex gap-2">
        <Link href={q(prev)} className="btn-ghost px-3 py-2">‹ Anterior</Link>
        {day !== today && <Link href={q(today)} className="btn-ghost px-3 py-2">Hoje</Link>}
        {next <= today && <Link href={q(next)} className="btn-ghost px-3 py-2">Próximo ›</Link>}
      </div>

      <div className="card p-3">
        <p className="text-2xl font-bold text-navy">{formatMoney(total) || "R$ 0,00"}</p>
        <p className="hint">total de comissões no período (já entra como despesa no lucro do Caixa)</p>
      </div>

      <ul className="space-y-3">
        {list.map((p) => (
          <li key={p.id} className="card space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{p.name}</p>
                <p className="text-sm text-slate-500">
                  {p.rows.length} atendimento{p.rows.length === 1 ? "" : "s"} · faturou {formatMoney(p.revenue) || "R$ 0,00"} · comissão atual {String(p.commission_percent ?? 0).replace(".", ",")}%
                </p>
              </div>
              <div className="text-right">
                <p className="text-lg font-bold text-emerald-700">{formatMoney(p.commission) || "R$ 0,00"}</p>
                <p className="hint">a receber</p>
              </div>
            </div>
            {p.rows.length > 0 && (
              <details>
                <summary className="cursor-pointer text-sm font-semibold text-coral">Ver atendimentos</summary>
                <ul className="mt-2 divide-y divide-slate-100 text-sm">
                  {p.rows.map((a) => {
                    const d = dateKey(new Date(a.starts_at), tz);
                    return (
                      <li key={a.id} className="flex justify-between gap-3 py-1.5">
                        <span>
                          <span className="text-slate-400">{weekdayName(d, true)} {dayLabel(d)} {timeLabel(a.starts_at, tz)} · </span>
                          {a.customers?.name ?? "Cliente"} <span className="text-slate-500">({a.services_label})</span>
                        </span>
                        <span className="shrink-0 text-right">{formatMoney(a.commission_cents ?? 0) || "R$ 0,00"}<br /><span className="text-xs text-slate-400">de {formatMoney(revenueOf(a)) || "R$ 0,00"}</span></span>
                      </li>
                    );
                  })}
                </ul>
              </details>
            )}
          </li>
        ))}
      </ul>
      <p className="hint">
        A porcentagem de cada profissional fica em <Link href="/painel/equipe" className="underline">Equipe</Link>. Mudar a porcentagem vale para os próximos atendimentos concluídos; os que já foram concluídos mantêm o valor calculado na hora.
      </p>
    </div>
  );
}
