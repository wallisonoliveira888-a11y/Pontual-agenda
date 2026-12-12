import type { Metadata } from "next";
import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { PlanLock } from "@/components/PlanLock";
import { dateKey, dayLabel } from "@/lib/time";
import { stars } from "@/lib/reviews";
import { toggleReviewHidden } from "./actions";

export const metadata: Metadata = { title: "Avaliações" };

type Review = {
  id: string; professional_id: string | null; customer_id: string | null; rating: number; comment: string | null;
  hidden: boolean; created_at: string; customers: { name: string } | null; appointments: { services_label: string } | null;
};

export default async function Page({ searchParams }: PageProps<"/painel/avaliacoes">) {
  const { supabase, business, modules } = await requireBusiness();
  if (!modules.has("reviews")) return <PlanLock module="reviews" title="Avaliações" />;
  const tz = business.timezone;
  if (!business.reviews_enabled) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold text-navy">Avaliações</h1>
        <p className="card text-sm text-slate-600">A avaliação do atendimento está desligada. Ligue em <Link href="/painel/ajustes" className="font-semibold text-coral">Ajustes</Link>.</p>
      </div>
    );
  }
  const sp = await searchParams;
  const filter = typeof sp.n === "string" && /^[1-5]$/.test(sp.n) ? Number(sp.n) : null;
  const [{ data }, { data: profs }] = await Promise.all([
    supabase.from("reviews")
      .select("id, professional_id, customer_id, rating, comment, hidden, created_at, customers(name), appointments(services_label)")
      .eq("business_id", business.id).order("created_at", { ascending: false }).limit(500).returns<Review[]>(),
    supabase.from("professionals").select("id, name").eq("business_id", business.id).order("sort"),
  ]);
  const all = data ?? [];
  const avg = all.length ? all.reduce((t, r) => t + r.rating, 0) / all.length : 0;
  const dist = [5, 4, 3, 2, 1].map((n) => ({ n, count: all.filter((r) => r.rating === n).length }));
  const byProf = (profs ?? []).map((p) => {
    const mine = all.filter((r) => r.professional_id === p.id);
    return { name: p.name, count: mine.length, avg: mine.length ? mine.reduce((t, r) => t + r.rating, 0) / mine.length : 0 };
  }).filter((p) => p.count > 0);
  const list = filter ? all.filter((r) => r.rating === filter) : all;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-navy">Avaliações</h1>
        <p className="text-sm text-slate-500">Na agenda, os atendimentos concluídos têm o botão &quot;⭐ Pedir avaliação&quot;, que manda o link pelo WhatsApp.</p>
      </div>

      {all.length === 0 ? (
        <p className="card text-center text-sm text-slate-500">Nenhuma avaliação ainda.</p>
      ) : (
        <>
          <div className="card flex flex-wrap items-center gap-6">
            <div className="text-center">
              <p className="text-4xl font-bold text-navy">{avg.toFixed(1).replace(".", ",")}</p>
              <p className="text-amber-500">{stars(avg)}</p>
              <p className="hint">{all.length} avaliaç{all.length === 1 ? "ão" : "ões"}</p>
            </div>
            <ul className="min-w-48 flex-1 space-y-1 text-sm">
              {dist.map((d) => (
                <li key={d.n}>
                  <Link href={filter === d.n ? "/painel/avaliacoes" : `/painel/avaliacoes?n=${d.n}`} className={`flex items-center gap-2 ${filter === d.n ? "font-semibold" : ""}`}>
                    <span className="w-8">{d.n} ★</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <span className="block h-full rounded-full bg-amber-400" style={{ width: `${(d.count / all.length) * 100}%` }} />
                    </span>
                    <span className="w-8 text-right text-slate-500">{d.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {byProf.length > 1 && (
            <section className="card">
              <h2 className="mb-2 font-semibold text-navy">Por profissional</h2>
              <ul className="divide-y divide-slate-100 text-sm">
                {byProf.map((p) => (
                  <li key={p.name} className="flex justify-between py-1.5">
                    <span>{p.name} <span className="text-slate-400">({p.count})</span></span>
                    <span><span className="text-amber-500">★</span> <b>{p.avg.toFixed(1).replace(".", ",")}</b></span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <ul className="space-y-2">
            {list.map((r) => (
              <li key={r.id} className={`card space-y-1 ${r.hidden ? "opacity-60" : ""}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p>
                    <span className="text-amber-500">{stars(r.rating)}</span>{" "}
                    {r.customer_id ? <Link href={`/painel/clientes/${r.customer_id}`} className="font-semibold hover:underline">{r.customers?.name}</Link> : <b>Cliente</b>}
                  </p>
                  <p className="hint">{dayLabel(dateKey(new Date(r.created_at), tz))}{r.appointments && <> · {r.appointments.services_label}</>}</p>
                </div>
                {r.comment && <p className="text-sm text-slate-700">“{r.comment}”</p>}
                {r.comment && business.reviews_public && (
                  <form action={toggleReviewHidden}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="hidden" value={r.hidden ? "0" : "1"} />
                    <button className="text-xs text-slate-400 hover:text-navy">{r.hidden ? "Mostrar no link" : "Esconder do link"}</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
