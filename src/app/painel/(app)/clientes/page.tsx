import type { Metadata } from "next";
import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { dateKey, dayLabel, daysSince, sinceLabel } from "@/lib/time";
import { formatMoney, formatPhone } from "@/lib/format";
import { ImportContacts } from "./ImportContacts";

export const metadata: Metadata = { title: "Clientes" };

type Stat = {
  id: string; name: string; phone: string; visits: number; no_shows: number;
  total_cents: number; last_visit: string | null; next_visit: string | null;
};

export default async function Page({ searchParams }: PageProps<"/painel/clientes">) {
  const { supabase, business } = await requireBusiness();
  const tz = business.timezone;
  const { q } = await searchParams;
  const search = typeof q === "string" ? q.trim() : "";
  const { data } = await supabase.rpc("customer_stats", { p_search: search || null });
  const list = (data ?? []) as Stat[];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-navy">Clientes</h1>
        <p className="text-sm text-slate-500">Todo mundo que já marcou horário, com histórico e quanto gastou.</p>
      </div>
      <ImportContacts />
      <form className="flex gap-2">
        <input name="q" defaultValue={search} placeholder="Buscar por nome ou telefone" className="input" />
        <button className="btn-dark">Buscar</button>
      </form>

      {list.length === 0 ? (
        <p className="card text-center text-sm text-slate-500">{search ? "Nenhum cliente encontrado." : "Os clientes aparecem aqui depois do primeiro agendamento."}</p>
      ) : (
        <ul className="card divide-y divide-slate-100 py-1">
          {list.map((c) => {
            const days = c.last_visit ? daysSince(c.last_visit, tz) : null;
            return (
              <li key={c.id}>
                <Link href={`/painel/clientes/${c.id}`} className="flex items-center justify-between gap-3 py-3 hover:bg-paper">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{c.name}</p>
                    <p className="text-xs text-slate-500">
                      {formatPhone(c.phone) || "sem telefone"}
                      {" · "}{c.visits} {c.visits === 1 ? "visita" : "visitas"}
                      {c.no_shows > 0 && <span className="text-red-600"> · {c.no_shows} falta(s)</span>}
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-xs">
                    <p className="font-semibold text-sm">{formatMoney(c.total_cents) || "R$ 0,00"}</p>
                    {c.next_visit ? (
                      <p className="text-sky-700">volta {dayLabel(dateKey(new Date(c.next_visit), tz))}</p>
                    ) : days !== null ? (
                      <p className={days >= 30 ? "text-amber-700" : "text-slate-500"}>veio {sinceLabel(days)}</p>
                    ) : null}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
