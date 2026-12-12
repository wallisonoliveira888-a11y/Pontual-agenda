import type { Metadata } from "next";
import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { PlanLock } from "@/components/PlanLock";
import { addDays, dateKey, dayLabel, localToDate, weekday, weekdayName } from "@/lib/time";
import { formatMoney } from "@/lib/format";
import { revenueOf } from "@/lib/cash";
import { periodRange, readPeriod } from "@/lib/period";

export const metadata: Metadata = { title: "Relatórios" };

type Row = {
  id: string; customer_id: string | null; starts_at: string; status: string;
  price_cents: number | null; paid_cents: number | null; payment_method: string | null;
  appointment_services: { service_id: string | null; name: string; price_cents: number | null }[];
};
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** Busca todas as linhas (o banco entrega no máximo 1000 por vez). */
async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null }>) {
  const out: T[] = [];
  for (let i = 0; i < 20; i++) {
    const { data } = await page(i * 1000, i * 1000 + 999);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  return (
    <span className="block h-2.5 w-full rounded-full bg-slate-100" title={label}>
      <span className="block h-full rounded-full bg-coral" style={{ width: `${max ? Math.max((value / max) * 100, 2) : 0}%` }} />
    </span>
  );
}

export default async function Page({ searchParams }: PageProps<"/painel/relatorios">) {
  const { supabase, business, modules } = await requireBusiness();
  if (!modules.has("reports")) return <PlanLock module="reports" title="Relatórios" />;
  const tz = business.timezone;
  const today = dateKey(new Date(), tz);
  const sp = await searchParams;
  const { day, period: p0 } = readPeriod(sp, today, "mes");
  const period = p0 === "dia" ? "semana" : p0;
  const { from, to, title, prev, next } = periodRange(day, period, today);
  const q = (d: string, p = period) => `/painel/relatorios?d=${d}&p=${p}`;
  const fromIso = localToDate(from, "00:00", tz).toISOString();
  const toIso = localToDate(to, "00:00", tz).toISOString();

  const rows = await fetchAll<Row>((a, b) =>
    supabase.from("appointments")
      .select("id, customer_id, starts_at, status, price_cents, paid_cents, payment_method, appointment_services(service_id, name, price_cents)")
      .eq("business_id", business.id).in("status", ["done", "no_show", "confirmed", "pending"])
      .gte("starts_at", fromIso).lt("starts_at", toIso).order("starts_at").range(a, b)
      .returns<Row[]>(),
  );
  const done = rows.filter((r) => r.status === "done");
  const noShows = rows.filter((r) => r.status === "no_show").length;
  const revenue = done.reduce((t, r) => t + revenueOf(r), 0);

  // Serviços mais vendidos (atendimentos concluídos)
  const svc = new Map<string, { name: string; count: number; value: number }>();
  for (const r of done) {
    for (const s of r.appointment_services) {
      const k = s.service_id ?? s.name;
      const cur = svc.get(k) ?? { name: s.name, count: 0, value: 0 };
      cur.count++;
      cur.value += r.payment_method === "pacote" ? 0 : s.price_cents ?? 0;
      svc.set(k, cur);
    }
  }
  const topServices = [...svc.values()].sort((a, b) => b.count - a.count || b.value - a.value).slice(0, 8);
  const maxSvc = Math.max(0, ...topServices.map((s) => s.count));

  // Produtos mais vendidos (se usa venda de produtos)
  const productRows = business.sales_enabled
    ? await fetchAll<{ name: string; qty: number; unit_price_cents: number; appointments: { status: string } | null }>((a, b) =>
        supabase.from("appointment_products").select("name, qty, unit_price_cents, appointments!inner(status, starts_at)")
          .eq("business_id", business.id).gte("appointments.starts_at", fromIso).lt("appointments.starts_at", toIso).range(a, b)
          .returns<{ name: string; qty: number; unit_price_cents: number; appointments: { status: string } | null }[]>(),
      )
    : [];
  const prod = new Map<string, { name: string; qty: number; value: number }>();
  for (const r of productRows) {
    if (r.appointments?.status !== "done") continue;
    const cur = prod.get(r.name) ?? { name: r.name, qty: 0, value: 0 };
    cur.qty += r.qty;
    cur.value += r.qty * r.unit_price_cents;
    prod.set(r.name, cur);
  }
  const topProducts = [...prod.values()].sort((a, b) => b.qty - a.qty).slice(0, 8);
  const maxProd = Math.max(0, ...topProducts.map((x) => x.qty));

  // Horários cheios: atendimentos (marcados e feitos) por dia da semana × hora
  const busy = rows.filter((r) => r.status !== "no_show");
  const hourOf = (iso: string) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(new Date(iso)));
  const grid = new Map<string, number>();
  const hours = new Set<number>();
  for (const r of busy) {
    const h = hourOf(r.starts_at);
    const wd = weekday(dateKey(new Date(r.starts_at), tz));
    hours.add(h);
    grid.set(`${wd}-${h}`, (grid.get(`${wd}-${h}`) ?? 0) + 1);
  }
  const hourList = hours.size ? Array.from({ length: Math.max(...hours) - Math.min(...hours) + 1 }, (_, i) => Math.min(...hours) + i) : [];
  const maxCell = Math.max(0, ...grid.values());
  const byWeekday = WEEK_ORDER.map((wd) => ({ wd, count: busy.filter((r) => weekday(dateKey(new Date(r.starts_at), tz)) === wd).length }));
  const maxWd = Math.max(0, ...byWeekday.map((x) => x.count));
  const byHour = hourList.map((h) => ({ h, count: WEEK_ORDER.reduce((t, wd) => t + (grid.get(`${wd}-${h}`) ?? 0), 0) }));
  const peak = [...grid.entries()].sort((a, b) => b[1] - a[1])[0];
  const quietHours = byHour.filter((x) => x.count > 0).sort((a, b) => a.count - b.count).slice(0, 2);
  // Tons de uma cor só: mais escuro = mais cheio
  const shade = (n: number) => {
    if (!n || !maxCell) return "bg-slate-50 text-slate-300";
    const r = n / maxCell;
    return r > 0.75 ? "bg-coral text-white" : r > 0.5 ? "bg-coral/70 text-white" : r > 0.25 ? "bg-coral/40 text-navy" : "bg-coral/15 text-navy";
  };

  // Faturamento por dia
  const days: string[] = [];
  for (let d = from; d < to; d = addDays(d, 1)) days.push(d);
  const perDay = days.map((d) => ({ d, value: done.filter((r) => dateKey(new Date(r.starts_at), tz) === d).reduce((t, r) => t + revenueOf(r), 0) }));
  const maxDay = Math.max(0, ...perDay.map((x) => x.value));

  // Clientes novos x que voltaram (primeira visita concluída dentro do período)
  const customerIds = [...new Set(done.map((r) => r.customer_id).filter((x): x is string => !!x))];
  // Novo = cadastrado (primeiro agendamento) dentro do período
  const created = customerIds.length
    ? await fetchAll<{ id: string }>((a, b) =>
        supabase.from("customers").select("id").eq("business_id", business.id).gte("created_at", fromIso).lt("created_at", toIso).range(a, b),
      )
    : [];
  const createdSet = new Set(created.map((c) => c.id));
  const newCustomers = customerIds.filter((id) => createdSet.has(id)).length;

  return (
    <div className="space-y-5">
      <div>
        <Link href="/painel/caixa" className="text-sm text-slate-500 hover:text-navy">‹ Caixa</Link>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold text-navy">Relatórios</h1>
          <div className="flex rounded-xl border border-slate-300 bg-white p-0.5 text-sm">
            {(["semana", "mes"] as const).map((pp) => (
              <Link key={pp} href={q(day, pp)} className={`rounded-lg px-3 py-1.5 ${period === pp ? "bg-navy text-white" : "text-slate-600"}`}>
                {pp === "semana" ? "Semana" : "Mês"}
              </Link>
            ))}
          </div>
        </div>
        <p className="text-sm text-slate-500 first-letter:uppercase">{title}</p>
      </div>
      <div className="flex gap-2">
        <Link href={q(prev)} className="btn-ghost px-3 py-2">‹ Anterior</Link>
        {from > today || to <= today ? <Link href={q(today)} className="btn-ghost px-3 py-2">Atual</Link> : null}
        {next <= today && <Link href={q(next)} className="btn-ghost px-3 py-2">Próximo ›</Link>}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="card p-3"><p className="text-xl font-bold text-emerald-700">{formatMoney(revenue) || "R$ 0,00"}</p><p className="hint">faturado em atendimentos</p></div>
        <div className="card p-3"><p className="text-xl font-bold text-navy">{done.length}</p><p className="hint">atendimentos feitos</p></div>
        <div className="card p-3"><p className="text-xl font-bold text-navy">{customerIds.length}</p><p className="hint">clientes{customerIds.length ? ` (${newCustomers} nov${newCustomers === 1 ? "o" : "os"})` : ""}</p></div>
        <div className="card p-3"><p className={`text-xl font-bold ${noShows ? "text-red-600" : "text-navy"}`}>{done.length + noShows ? Math.round((noShows / (done.length + noShows)) * 100) : 0}%</p><p className="hint">faltas ({noShows})</p></div>
      </div>

      <section className="card space-y-3">
        <h2 className="font-semibold text-navy">Serviços mais vendidos</h2>
        {topServices.length === 0 ? <p className="text-sm text-slate-500">Nenhum atendimento concluído no período.</p> : (
          <ul className="space-y-2 text-sm">
            {topServices.map((s) => (
              <li key={s.name} className="grid grid-cols-[8rem_1fr_auto] items-center gap-3 sm:grid-cols-[11rem_1fr_auto]">
                <span className="truncate">{s.name}</span>
                <Bar value={s.count} max={maxSvc} label={`${s.name}: ${s.count}`} />
                <span className="text-right"><b>{s.count}×</b> <span className="text-slate-500">{formatMoney(s.value)}</span></span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {business.sales_enabled && (
        <section className="card space-y-3">
          <h2 className="font-semibold text-navy">Produtos mais vendidos</h2>
          {topProducts.length === 0 ? <p className="text-sm text-slate-500">Nenhum produto vendido no período.</p> : (
            <ul className="space-y-2 text-sm">
              {topProducts.map((s) => (
                <li key={s.name} className="grid grid-cols-[8rem_1fr_auto] items-center gap-3 sm:grid-cols-[11rem_1fr_auto]">
                  <span className="truncate">{s.name}</span>
                  <Bar value={s.qty} max={maxProd} label={`${s.name}: ${s.qty}`} />
                  <span className="text-right"><b>{s.qty} un</b> <span className="text-slate-500">{formatMoney(s.value)}</span></span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="card space-y-3">
        <div>
          <h2 className="font-semibold text-navy">Horários cheios</h2>
          <p className="hint">Quantos atendimentos começaram em cada dia e hora (marcados e feitos). Mais escuro = mais cheio.</p>
        </div>
        {busy.length === 0 ? <p className="text-sm text-slate-500">Sem atendimentos no período.</p> : (
          <>
            {peak && (
              <p className="text-sm text-slate-700">
                Mais cheio: <b>{weekdayName(addDays("2026-01-04", Number(peak[0].split("-")[0])))} às {peak[0].split("-")[1]}h</b>.
                {quietHours.length > 0 && <> Mais vazio: <b>{quietHours.map((x) => `${x.h}h`).join(" e ")}</b> (bom para promoção).</>}
              </p>
            )}
            <div className="overflow-x-auto">
              <table className="w-full border-separate border-spacing-0.5 text-center text-[11px]">
                <thead>
                  <tr>
                    <th />
                    {hourList.map((h) => <th key={h} className="font-medium text-slate-500">{h}h</th>)}
                  </tr>
                </thead>
                <tbody>
                  {WEEK_ORDER.map((wd) => (
                    <tr key={wd}>
                      <th className="pr-1 text-left font-medium capitalize text-slate-600">{weekdayName(addDays("2026-01-04", wd), true)}</th>
                      {hourList.map((h) => {
                        const n = grid.get(`${wd}-${h}`) ?? 0;
                        return (
                          <td key={h} className={`h-7 min-w-7 rounded ${shade(n)}`} title={`${weekdayName(addDays("2026-01-04", wd))} ${h}h: ${n} atendimento${n === 1 ? "" : "s"}`}>
                            {n || ""}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="space-y-1.5 text-sm">
              {byWeekday.map((x) => (
                <li key={x.wd} className="grid grid-cols-[5rem_1fr_2.5rem] items-center gap-3">
                  <span className="capitalize">{weekdayName(addDays("2026-01-04", x.wd))}</span>
                  <Bar value={x.count} max={maxWd} label={`${x.count}`} />
                  <span className="text-right font-semibold">{x.count}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold text-navy">Faturamento por dia</h2>
        <div className="flex h-36 items-end gap-0.5">
          {perDay.map((x) => (
            <div key={x.d} className="group relative flex h-full flex-1 flex-col justify-end" title={`${dayLabel(x.d)}: ${formatMoney(x.value) || "R$ 0,00"}`}>
              <div className={`rounded-t ${x.value ? "bg-coral" : "bg-slate-100"}`} style={{ height: `${maxDay ? Math.max((x.value / maxDay) * 100, x.value ? 3 : 1) : 1}%` }} />
            </div>
          ))}
        </div>
        <div className="flex justify-between text-[11px] text-slate-500">
          <span>{dayLabel(from)}</span>
          {maxDay > 0 && <span>maior dia: {formatMoney(maxDay)} ({dayLabel(perDay.find((x) => x.value === maxDay)!.d)})</span>}
          <span>{dayLabel(addDays(to, -1))}</span>
        </div>
      </section>
      <p className="hint">Valores dos atendimentos concluídos. Vendas de pacotes e despesas ficam no Caixa.</p>
    </div>
  );
}
