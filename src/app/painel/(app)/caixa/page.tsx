import type { Metadata } from "next";
import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { PlanLock } from "@/components/PlanLock";
import { dateKey, dayLabel, localToDate, timeLabel, weekdayName } from "@/lib/time";
import { periodRange, readPeriod } from "@/lib/period";
import { formatMoney } from "@/lib/format";
import { PAYMENT_METHODS, paymentLabel, revenueOf } from "@/lib/cash";
import { CloseCashForm } from "./CloseCashForm";
import { categoryLabel, fixedOccurrences, type FixedExpense } from "@/lib/expenses";
import { reopenCash } from "./actions";

export const metadata: Metadata = { title: "Caixa" };

type Row = {
  id: string; professional_id: string; starts_at: string; status: string; services_label: string;
  price_cents: number | null; paid_cents: number | null; payment_method: string | null;
  commission_cents?: number | null;
  products_cents?: number;
  customers: { name: string } | null;
};
export default async function Page({ searchParams }: PageProps<"/painel/caixa">) {
  const { supabase, business, modules } = await requireBusiness();
  if (!modules.has("finance")) return <PlanLock module="finance" title="Caixa" />;
  const tz = business.timezone;
  const sp = await searchParams;
  const today = dateKey(new Date(), tz);
  const { day, period } = readPeriod(sp, today);
  const { from, to, title, prev, next } = periodRange(day, period, today);
  const commissionsOn = business.commissions_enabled === true;
  const salesOn = business.sales_enabled === true;

  const [{ data }, { data: profs }, { data: closing }] = await Promise.all([
    supabase.from("appointments")
      .select(`id, professional_id, starts_at, status, services_label, price_cents, paid_cents, payment_method, customers(name)${commissionsOn ? ", commission_cents" : ""}${salesOn ? ", products_cents" : ""}`)
      .eq("business_id", business.id).in("status", ["done", "no_show"])
      .gte("starts_at", localToDate(from, "00:00", tz).toISOString())
      .lt("starts_at", localToDate(to, "00:00", tz).toISOString())
      .order("starts_at").returns<Row[]>(),
    supabase.from("professionals").select("id, name").eq("business_id", business.id).order("sort"),
    period === "dia" && business.cash_closing_enabled
      ? supabase.from("cash_closings").select("*").eq("business_id", business.id).eq("day", day).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const [{ data: oneOff }, { data: fixedList }] = business.expenses_enabled
    ? await Promise.all([
        supabase.from("expenses").select("id, description, category, amount_cents, date").eq("business_id", business.id).gte("date", from).lt("date", to),
        supabase.from("fixed_expenses").select("*").eq("business_id", business.id).returns<FixedExpense[]>(),
      ])
    : [{ data: [] }, { data: [] as FixedExpense[] }];
  const doneRows = (data ?? []).filter((a) => a.status === "done");
  // Material usado (ficha de consumo) dos atendimentos do período
  const { data: used } = business.expenses_enabled && (business.stock_enabled || salesOn)
    ? await supabase.from("stock_movements")
        .select("cost_cents, appointments!inner(starts_at)")
        .eq("business_id", business.id).in("kind", ["consumo", "venda"])
        .gte("appointments.starts_at", localToDate(from, "00:00", tz).toISOString())
        .lt("appointments.starts_at", localToDate(to, "00:00", tz).toISOString())
    : { data: [] as { cost_cents: number }[] };
  const materialTotal = (used ?? []).reduce((t, m) => t + (m.cost_cents ?? 0), 0);
  const commissionTotal = commissionsOn ? doneRows.reduce((t, a) => t + (a.commission_cents ?? 0), 0) : 0;
  const expenseItems = [
    ...(oneOff ?? []),
    ...fixedOccurrences(fixedList ?? [], from, to),
    // Comissões entram sozinhas como despesa
    ...(commissionTotal > 0 ? [{ id: "comissoes", description: "Comissões", category: "comissoes", amount_cents: commissionTotal, date: from }] : []),
    ...(materialTotal > 0 ? [{ id: "material", description: "Material usado", category: "material", amount_cents: materialTotal, date: from }] : []),
  ];
  const expensesTotal = expenseItems.reduce((t, e) => t + e.amount_cents, 0);
  const byCategory = [...new Set(expenseItems.map((e) => e.category))]
    .map((c) => ({ label: categoryLabel(c), value: expenseItems.filter((e) => e.category === c).reduce((t, e) => t + e.amount_cents, 0) }))
    .sort((a, b) => b.value - a.value);

  const done = doneRows;
  // Pacotes e planos vendidos no período (entram no faturamento no dia da venda)
  const { data: pkgSales } = business.packages_enabled
    ? await supabase.from("customer_packages").select("id, name, price_cents, payment_method, created_at, customers(name)")
        .eq("business_id", business.id)
        .gte("created_at", localToDate(from, "00:00", tz).toISOString())
        .lt("created_at", localToDate(to, "00:00", tz).toISOString())
        .order("created_at")
        .returns<{ id: string; name: string; price_cents: number; payment_method: string | null; created_at: string; customers: { name: string } | null }[]>()
    : { data: [] };
  const sales = pkgSales ?? [];
  const packagesTotal = sales.reduce((t, s) => t + s.price_cents, 0);
  const noShows = (data ?? []).filter((a) => a.status === "no_show").length;
  const total = done.reduce((t, a) => t + revenueOf(a), 0) + packagesTotal;
  const byMethod = [...PAYMENT_METHODS.map((m) => m.value), "pacote", null].map((m) => ({
    label: paymentLabel(m),
    value: done.filter((a) => (a.payment_method ?? null) === m).reduce((t, a) => t + revenueOf(a), 0)
      + sales.filter((s) => (s.payment_method ?? null) === m).reduce((t, s) => t + s.price_cents, 0),
    count: done.filter((a) => (a.payment_method ?? null) === m).length + sales.filter((s) => (s.payment_method ?? null) === m).length,
  })).filter((x) => x.count > 0);
  const byProf = (profs ?? []).map((p) => ({
    name: p.name,
    value: done.filter((a) => a.professional_id === p.id).reduce((t, a) => t + revenueOf(a), 0),
    count: done.filter((a) => a.professional_id === p.id).length,
    commission: done.filter((a) => a.professional_id === p.id).reduce((t, a) => t + (a.commission_cents ?? 0), 0),
  })).filter((x) => x.count > 0);
  // Quanto do faturado veio de produtos (o que foi cobrado a menos sai dos serviços)
  const productsTotal = done.reduce((t, a) => t + Math.min(a.products_cents ?? 0, revenueOf(a)), 0);
  const cash = done.filter((a) => a.payment_method === "dinheiro").reduce((t, a) => t + revenueOf(a), 0)
    + sales.filter((s) => s.payment_method === "dinheiro").reduce((t, s) => t + s.price_cents, 0);
  const q = (d: string, p = period) => `/painel/caixa?d=${d}&p=${p}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-navy first-letter:uppercase">{title}</h1>
        <div className="flex rounded-xl border border-slate-300 bg-white p-0.5 text-sm">
          {(["dia", "semana", "mes"] as const).map((p) => (
            <Link key={p} href={q(day, p)} className={`rounded-lg px-3 py-1.5 ${period === p ? "bg-navy text-white" : "text-slate-600"}`}>
              {p === "dia" ? "Dia" : p === "semana" ? "Semana" : "Mês"}
            </Link>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href={q(prev)} className="btn-ghost px-3 py-2">‹ Anterior</Link>
        {day !== today && <Link href={q(today)} className="btn-ghost px-3 py-2">Hoje</Link>}
        {next <= today && <Link href={q(next)} className="btn-ghost px-3 py-2">Próximo ›</Link>}
        <Link href={`/painel/relatorios?d=${day}&p=${period === "dia" ? "mes" : period}`} className="btn-ghost ml-auto px-3 py-2">{modules.has("reports") ? "📊" : "🔒"} Relatórios</Link>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="card p-3"><p className="text-xl font-bold text-emerald-700">{formatMoney(total) || "R$ 0,00"}</p><p className="hint">faturado</p></div>
        <div className="card p-3"><p className="text-xl font-bold text-navy">{done.length}</p><p className="hint">atendimentos</p></div>
        <div className="card p-3"><p className="text-xl font-bold text-navy">{done.length ? formatMoney(Math.round((total - packagesTotal) / done.length)) : "-"}</p><p className="hint">média por cliente</p></div>
        <div className="card p-3"><p className="text-xl font-bold text-red-600">{noShows}</p><p className="hint">faltas</p></div>
      </div>
      {packagesTotal > 0 && (
        <section className="card">
          <h2 className="mb-2 font-semibold text-navy">Pacotes e planos vendidos</h2>
          <ul className="divide-y divide-slate-100 text-sm">
            {sales.map((s) => (
              <li key={s.id} className="flex justify-between gap-3 py-1.5">
                <span>{period !== "dia" && <span className="text-slate-400">{dayLabel(dateKey(new Date(s.created_at), tz))} · </span>}{s.customers?.name} <span className="text-slate-500">({s.name})</span></span>
                <span className="text-right"><b>{formatMoney(s.price_cents)}</b><br /><span className="text-xs text-slate-400">{paymentLabel(s.payment_method)}</span></span>
              </li>
            ))}
          </ul>
          <p className="hint mt-1">Já somados no faturado. Atendimentos usados do pacote aparecem como R$ 0.</p>
        </section>
      )}
      {salesOn && productsTotal > 0 && (
        <p className="-mt-2 text-sm text-slate-600">
          Serviços <b>{formatMoney(total - productsTotal - packagesTotal) || "R$ 0,00"}</b> · Produtos vendidos <b>{formatMoney(productsTotal)}</b>
        </p>
      )}

      {business.expenses_enabled && (
        <section className="card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-navy">Lucro</h2>
            <Link href="/painel/despesas" className="text-sm font-semibold text-coral">Lançar despesas</Link>
          </div>
          <ul className="space-y-1 text-sm">
            <li className="flex justify-between"><span>Faturado</span><span className="text-emerald-700">{formatMoney(total) || "R$ 0,00"}</span></li>
            <li className="flex justify-between"><span>Despesas</span><span className="text-red-600">− {formatMoney(expensesTotal) || "R$ 0,00"}</span></li>
            <li className="flex justify-between border-t border-slate-100 pt-1 text-base font-bold">
              <span>{total - expensesTotal >= 0 ? "Sobrou" : "Faltou"}</span>
              <span className={total - expensesTotal >= 0 ? "text-emerald-700" : "text-red-600"}>{formatMoney(Math.abs(total - expensesTotal)) || "R$ 0,00"}</span>
            </li>
          </ul>
          {byCategory.length > 0 && (
            <div>
              <p className="label">Para onde foi o dinheiro</p>
              <ul className="space-y-1 text-sm">
                {byCategory.map((c) => (
                  <li key={c.label} className="flex justify-between">
                    <span>{c.label} <span className="text-slate-400">({Math.round((c.value / expensesTotal) * 100)}%)</span></span>
                    <span>{formatMoney(c.value)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {commissionTotal > 0 && <p className="hint">As comissões já entram sozinhas. Não precisa lançar de novo em Despesas.</p>}
          {materialTotal > 0 && <p className="hint">Material usado vem da ficha de consumo e dos produtos vendidos (pelo custo). Compras para o estoque não entram aqui: o material conta quando é usado.</p>}
          {period === "dia" && expenseItems.some((e) => "fixed" in e) && <p className="hint">Despesas fixas entram no dia do vencimento. Veja o mês para ter a visão completa.</p>}
        </section>
      )}

      {byMethod.length > 0 && (
        <section className="card">
          <h2 className="mb-2 font-semibold text-navy">Por forma de pagamento</h2>
          <ul className="divide-y divide-slate-100 text-sm">
            {byMethod.map((m) => (
              <li key={m.label} className="flex justify-between py-1.5"><span>{m.label} <span className="text-slate-400">({m.count})</span></span><b>{formatMoney(m.value)}</b></li>
            ))}
          </ul>
        </section>
      )}

      {(byProf.length > 1 || (commissionsOn && byProf.length > 0)) && (
        <section className="card">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="font-semibold text-navy">Por profissional</h2>
            {commissionsOn && <Link href={`/painel/comissoes?d=${day}&p=${period}`} className="text-sm font-semibold text-coral">Ver comissões</Link>}
          </div>
          <ul className="divide-y divide-slate-100 text-sm">
            {byProf.map((p) => (
              <li key={p.name} className="flex justify-between py-1.5">
                <span>{p.name} <span className="text-slate-400">({p.count})</span></span>
                <span className="text-right"><b>{formatMoney(p.value)}</b>{commissionsOn && <><br /><span className="text-xs text-slate-500">comissão {formatMoney(p.commission) || "R$ 0,00"}</span></>}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {period === "dia" && business.cash_closing_enabled && (
        <section className="card space-y-3">
          <h2 className="font-semibold text-navy">Fechamento de caixa</h2>
          {closing ? (
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-emerald-700">Caixa fechado ✓ às {timeLabel(closing.closed_at, tz)}</p>
              <p>Faturado no dia: <b>{formatMoney(closing.total_cents ?? 0) || "R$ 0,00"}</b></p>
              <p>Deveria ter na gaveta: <b>{formatMoney(closing.expected_cash_cents ?? 0) || "R$ 0,00"}</b></p>
              {closing.counted_cents !== null && (
                <p>
                  Contado: <b>{formatMoney(closing.counted_cents) || "R$ 0,00"}</b>{" "}
                  {(() => {
                    const diff = closing.counted_cents - (closing.expected_cash_cents ?? 0);
                    return diff === 0 ? <span className="text-emerald-700">(batendo)</span> : diff > 0 ? <span className="text-sky-700">(sobrando {formatMoney(diff)})</span> : <span className="text-red-600">(faltando {formatMoney(-diff)})</span>;
                  })()}
                </p>
              )}
              {closing.notes && <p className="italic text-slate-500">“{closing.notes}”</p>}
              <form action={reopenCash} className="pt-2">
                <input type="hidden" name="day" value={day} />
                <button className="text-xs text-slate-400 hover:text-red-600">Reabrir caixa</button>
              </form>
            </div>
          ) : day > today ? (
            <p className="text-sm text-slate-500">Esse dia ainda não chegou.</p>
          ) : (
            <CloseCashForm day={day} cashCents={cash} />
          )}
        </section>
      )}

      <section className="space-y-2">
        <h2 className="font-semibold text-navy">Atendimentos concluídos</h2>
        {done.length === 0 ? (
          <p className="card text-center text-sm text-slate-500">
            Nenhum atendimento concluído {period === "dia" ? "neste dia" : period === "semana" ? "nesta semana" : "neste mês"}.
            {period === "dia" && day <= today && <> <Link href={`/painel/finalizar?d=${day}`} className="font-semibold text-coral">Finalizar o dia</Link></>}
          </p>
        ) : (
          <ul className="card divide-y divide-slate-100 py-1 text-sm">
            {done.map((a) => {
              const d = dateKey(new Date(a.starts_at), tz);
              return (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2">
                  <span>
                    {period !== "dia" && <span className="text-slate-400">{weekdayName(d, true)} {dayLabel(d)} · </span>}
                    {timeLabel(a.starts_at, tz)} · {a.customers?.name} <span className="text-slate-500">({a.services_label})</span>
                  </span>
                  <span className="shrink-0 text-right"><b>{formatMoney(revenueOf(a)) || "R$ 0,00"}</b><br /><span className="text-xs text-slate-400">{paymentLabel(a.payment_method)}</span></span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
