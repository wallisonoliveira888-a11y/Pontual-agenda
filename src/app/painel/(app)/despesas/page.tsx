import type { Metadata } from "next";
import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { PlanLock } from "@/components/PlanLock";
import { dateKey, dayLabel } from "@/lib/time";
import { formatMoney } from "@/lib/format";
import { categoryLabel, fixedOccurrences, type FixedExpense } from "@/lib/expenses";
import { ExpenseForm } from "./ExpenseForm";
import { deleteExpense, endFixedExpense } from "./actions";

export const metadata: Metadata = { title: "Despesas" };

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
function monthShift(date: string, n: number) {
  const [y, m] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10);
}

export default async function Page({ searchParams }: PageProps<"/painel/despesas">) {
  const { supabase, business, modules } = await requireBusiness();
  if (!modules.has("finance")) return <PlanLock module="finance" title="Despesas" />;
  const sp = await searchParams;
  const today = dateKey(new Date(), business.timezone);
  const month = typeof sp.m === "string" && /^\d{4}-\d{2}$/.test(sp.m) ? `${sp.m}-01` : today.slice(0, 8) + "01";
  const next = monthShift(month, 1);

  const [{ data: oneOff }, { data: fixed }] = await Promise.all([
    supabase.from("expenses").select("*").eq("business_id", business.id).gte("date", month).lt("date", next).order("date", { ascending: false }),
    supabase.from("fixed_expenses").select("*").eq("business_id", business.id).order("day_of_month").returns<FixedExpense[]>(),
  ]);
  const fixedThisMonth = fixedOccurrences(fixed ?? [], month, next);
  const total = (oneOff ?? []).reduce((t, e) => t + e.amount_cents, 0) + fixedThisMonth.reduce((t, e) => t + e.amount_cents, 0);
  const activeFixed = (fixed ?? []).filter((f) => !f.ends_on || f.ends_on >= today);
  const title = `${MONTHS[Number(month.slice(5, 7)) - 1]} de ${month.slice(0, 4)}`;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/painel/caixa?p=mes" className="text-sm text-slate-500 hover:text-navy">‹ Caixa</Link>
        <h1 className="mt-1 text-xl font-bold text-navy">Despesas</h1>
        <p className="text-sm text-slate-500">Aluguel, contas, compras... O Caixa desconta tudo isso do faturamento e mostra o lucro.</p>
      </div>
      {!business.expenses_enabled && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Despesas e lucro estão desligados em <Link href="/painel/ajustes" className="font-semibold underline">Ajustes</Link>. Você pode lançar, mas o Caixa não mostra o lucro.
        </p>
      )}

      <section className="card"><ExpenseForm today={today} /></section>

      {activeFixed.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold text-navy">Fixas (todo mês)</h2>
          <ul className="card divide-y divide-slate-100 py-1 text-sm">
            {activeFixed.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-3 py-2">
                <span>{f.description} <span className="text-slate-400">· {categoryLabel(f.category)} · dia {f.day_of_month}</span></span>
                <span className="flex shrink-0 items-center gap-3">
                  <b>{formatMoney(f.amount_cents)}</b>
                  <form action={endFixedExpense}>
                    <input type="hidden" name="id" value={f.id} />
                    <button className="text-xs text-slate-400 hover:text-red-600">Encerrar</button>
                  </form>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-navy first-letter:uppercase">{title}: {formatMoney(total) || "R$ 0,00"}</h2>
          <div className="flex gap-2">
            <Link href={`/painel/despesas?m=${monthShift(month, -1).slice(0, 7)}`} className="btn-ghost px-3 py-1.5 text-xs">‹ Mês anterior</Link>
            {next <= today && <Link href={`/painel/despesas?m=${next.slice(0, 7)}`} className="btn-ghost px-3 py-1.5 text-xs">Próximo ›</Link>}
          </div>
        </div>
        {(oneOff ?? []).length + fixedThisMonth.length === 0 ? (
          <p className="card text-center text-sm text-slate-500">Nenhuma despesa neste mês.</p>
        ) : (
          <ul className="card divide-y divide-slate-100 py-1 text-sm">
            {[...(oneOff ?? []).map((e) => ({ ...e, fixed: false })), ...fixedThisMonth]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2">
                  <span>
                    <span className="text-slate-400">{dayLabel(e.date)} · </span>{e.description}
                    <span className="text-slate-400"> · {categoryLabel(e.category)}{e.fixed && " · fixa"}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3">
                    <b>{formatMoney(e.amount_cents)}</b>
                    {!e.fixed && (
                      <form action={deleteExpense}>
                        <input type="hidden" name="id" value={e.id} />
                        <button className="text-xs text-slate-400 hover:text-red-600">Excluir</button>
                      </form>
                    )}
                  </span>
                </li>
              ))}
          </ul>
        )}
      </section>
      <p className="hint">Dica: despesas que vencem dia 31 entram no último dia dos meses mais curtos.</p>
    </div>
  );
}
