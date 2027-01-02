import { requireAdmin } from "@/lib/admin";
import Link from "next/link";
import { GRACE_DAYS, getPlan } from "@/lib/plans";
import { formatMoney } from "@/lib/format";
import type { AccessState } from "@/lib/subscription";
import { loadRows, type Row } from "./data";
import { LoadError, STATE_LABEL, StateBadge, fmtDate } from "./ui";

export const dynamic = "force-dynamic";

const FILTERS: { id: "todos" | AccessState; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "active", label: "Pagos / liberados" },
  { id: "trial", label: "Em teste" },
  { id: "grace", label: "Vencidos" },
  { id: "blocked", label: "Bloqueados" },
  { id: "courtesy", label: "Cortesia" },
];

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";
  const f = typeof sp.f === "string" ? sp.f : "todos";
  let rows: Row[];
  try {
    rows = await loadRows();
  } catch (e) {
    console.error("[admin] lista:", e);
    return <LoadError message={(e as Error)?.message ?? String(e)} />;
  }

  const count = (s: AccessState) => rows.filter((r) => r.access.state === s).length;
  const paying = rows.filter((r) => r.lastPayment && r.lastPayment.amount_cents > 0 && r.access.state === "active").length;
  const total = rows.reduce((s, r) => s + r.paidTotal, 0);

  const shown = rows.filter((r) => {
    if (f !== "todos" && r.access.state !== f) return false;
    if (!q) return true;
    return [r.business.name, r.business.slug, r.ownerEmail ?? "", r.business.phone ?? ""].some((t) => t.toLowerCase().includes(q));
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-navy">Estabelecimentos e assinaturas</h1>
        <Link href="/admin/whatsapp" className="btn-ghost px-3 py-1.5 text-xs">WhatsApp do Pontual</Link>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Cadastrados" value={rows.length} />
        <Stat label="Pagantes" value={paying} hint={`${count("active")} pagos ou liberados`} />
        <Stat label="Em teste grátis" value={count("trial")} />
        <Stat label="Recebido no total" value={formatMoney(total)} hint={`${count("blocked")} bloqueados · ${count("grace")} vencidos`} />
      </section>

      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Buscar por nome, link, e-mail ou telefone" className="input max-w-sm flex-1" />
        <input type="hidden" name="f" value={f} />
        <button className="btn-dark">Buscar</button>
      </form>

      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((x) => (
          <Link
            key={x.id}
            href={{ pathname: "/admin", query: { ...(q ? { q } : {}), f: x.id } }}
            className={`rounded-full px-3 py-1 text-sm ${f === x.id ? "bg-navy text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`}
          >
            {x.label}
          </Link>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="card text-sm text-slate-500">Nenhum estabelecimento encontrado.</p>
      ) : (
        <ul className="space-y-2">
          {shown.map((r) => {
            const plan = getPlan(r.sub?.plan);
            return (
              <li key={r.business.id}>
                <Link href={`/admin/${r.business.id}`} className="card flex flex-wrap items-center justify-between gap-3 hover:border-navy/40">
                  <div className="min-w-0">
                    <p className="font-semibold text-navy">{r.business.name}</p>
                    <p className="truncate text-xs text-slate-500">
                      /{r.business.slug} · {r.ownerEmail ?? "sem e-mail"} · desde {fmtDate(r.business.created_at)}
                    </p>
                  </div>
                  <div className="text-right text-sm">
                    <StateBadge state={r.access.state} />
                    <p className="mt-1 text-xs text-slate-500">
                      {r.access.state === "courtesy"
                        ? "Sem cobrança"
                        : `${plan ? `${plan.name} · ` : ""}${r.access.until ? `até ${fmtDate(r.access.until)}` : "vencido"}`}
                      {r.paidTotal > 0 ? ` · pagou ${formatMoney(r.paidTotal)}` : ""}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <p className="hint">Legenda: {Object.values(STATE_LABEL).map((s) => s.text).join(" · ")}. &quot;Vencido&quot; ainda usa por {GRACE_DAYS} dias antes de bloquear.</p>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="card">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-xl font-bold text-navy">{value}</p>
      {hint && <p className="hint mt-0.5">{hint}</p>}
    </div>
  );
}
