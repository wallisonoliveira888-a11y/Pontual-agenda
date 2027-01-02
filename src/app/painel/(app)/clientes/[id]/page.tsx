import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireBusiness } from "@/lib/owner";
import { dateKey, dayLabel, daysSince, sinceLabel, timeLabel, weekdayName } from "@/lib/time";
import { formatMoney, formatPhone, whatsappLink } from "@/lib/format";
import { paymentLabel, revenueOf } from "@/lib/cash";
import { clearPrepay } from "../actions";
import { CustomerForm } from "./CustomerForm";
import { loyaltyFor, stampDots } from "@/lib/loyalty";
import { redeemLoyalty, undoRedeem } from "../../actions";
import { activePackagesFor, kindLabel, remainingLabel, type ActivePackage } from "@/lib/packages";
import { RenewForm, SellForm, type Template } from "../../pacotes/forms";
import { cancelPackage } from "../../pacotes/actions";
import { getSegment } from "@/lib/segments";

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
  // Pix antecipado: este cliente já faltou o bastante para precisar pagar antes?
  const [{ data: faults }, { data: prepayRule }] = business.prepay_enabled
    ? await Promise.all([
        supabase.rpc("prepay_faults", { p_customer_id: c.id }),
        supabase.from("prepay_rules").select("fault_limit").eq("business_id", business.id).maybeSingle<{ fault_limit: number }>(),
      ])
    : [{ data: 0 }, { data: null }];
  const needsPrepay = prepayRule !== null && Number(faults ?? 0) >= prepayRule.fault_limit;
  const loyaltyOn = business.loyalty_enabled === true;
  const [loyalty, { data: redemptions }] = loyaltyOn
    ? await Promise.all([
        loyaltyFor(supabase, true, [c.id]),
        supabase.from("loyalty_redemptions").select("id, reward, created_at").eq("customer_id", c.id).order("created_at", { ascending: false }).limit(20),
      ])
    : [new Map(), { data: [] as { id: string; reward: string; created_at: string }[] }];
  const stamps = loyalty.get(c.id)?.stamps ?? 0;
  const packagesOn = business.packages_enabled === true;
  const [pkgMap, { data: templates }, { data: pastPkgs }] = packagesOn
    ? await Promise.all([
        activePackagesFor(supabase, true, [c.id]),
        supabase.from("package_templates").select("*").eq("business_id", business.id).eq("active", true).order("created_at").returns<Template[]>(),
        supabase.from("customer_packages").select("id, name, kind, price_cents, starts_on, ends_on, cancelled_at").eq("customer_id", c.id)
          .order("starts_on", { ascending: false }).limit(12)
          .returns<{ id: string; name: string; kind: string; price_cents: number; starts_on: string; ends_on: string; cancelled_at: string | null }[]>(),
      ])
    : [new Map<string, ActivePackage[]>(), { data: [] as Template[] }, { data: [] }];
  const activePkgs: ActivePackage[] = pkgMap.get(c.id) ?? [];
  const todayKey = dateKey(new Date(), tz);
  const goal = business.loyalty_goal ?? 10;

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
      {needsPrepay && (
        <form action={clearPrepay} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <input type="hidden" name="id" value={c.id} />
          <span>Faltou {faults} {faults === 1 ? "vez" : "vezes"}: precisa fazer um Pix para marcar pelo link.</span>
          <button className="btn-ghost px-3 py-1.5 text-xs">Liberar do Pix</button>
        </form>
      )}
      {(favorite || avgGap) && (
        <p className="text-sm text-slate-600">
          {favorite && <>Costuma fazer <b>{favorite}</b>. </>}
          {avgGap && <>Volta em média a cada <b>{avgGap} dias</b>.</>}
        </p>
      )}

      {loyaltyOn && (
        <section className="card space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-navy">Cartão fidelidade</h2>
            <span className="text-sm text-slate-500">{Math.min(stamps, goal)} de {goal} selos</span>
          </div>
          <p className="text-xl tracking-widest text-coral">{stampDots(stamps, goal)}</p>
          {stamps >= goal ? (
            <form action={redeemLoyalty} className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <input type="hidden" name="customer_id" value={c.id} />
              <span>🎁 Ganhou: <b>{business.loyalty_reward}</b>{stamps >= goal * 2 && <> ({Math.floor(stamps / goal)} prêmios)</>}</span>
              <button className="rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-600">Usar prêmio</button>
            </form>
          ) : (
            <p className="text-sm text-slate-500">Faltam {goal - stamps} para ganhar: {business.loyalty_reward}</p>
          )}
          {(redemptions ?? []).length > 0 && (
            <ul className="space-y-1 border-t border-slate-100 pt-2 text-sm">
              {(redemptions ?? []).map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2">
                  <span>🎁 {r.reward} <span className="text-slate-400">· usado em {dayLabel(dateKey(new Date(r.created_at), tz))}</span></span>
                  <form action={undoRedeem}>
                    <input type="hidden" name="id" value={r.id} />
                    <button className="text-xs text-slate-400 hover:text-red-600">desfazer</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {packagesOn && (
        <section className="card space-y-3">
          <h2 className="font-semibold text-navy">Pacotes e planos</h2>
          {activePkgs.length > 0 ? (
            <ul className="space-y-2">
              {activePkgs.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-violet-50 px-3 py-2 text-sm">
                  <span>📦 <b>{p.name}</b> <span className="text-slate-500">({kindLabel(p.kind)})</span> · {remainingLabel(p)} · até {dayLabel(p.ends_on)}</span>
                  <span className="flex items-center gap-2">
                    {p.kind === "plano" && <RenewForm id={p.id} label={p.name} />}
                    <form action={cancelPackage}>
                      <input type="hidden" name="id" value={p.id} />
                      <button className="text-xs text-slate-400 hover:text-red-600">Cancelar</button>
                    </form>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">Nenhum pacote ou plano ativo.</p>
          )}
          {(pastPkgs ?? []).some((p) => !activePkgs.some((a) => a.id === p.id)) && (
            <details className="text-sm">
              <summary className="cursor-pointer text-slate-500">Anteriores</summary>
              <ul className="mt-1 space-y-1">
                {(pastPkgs ?? []).filter((p) => !activePkgs.some((a) => a.id === p.id)).map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>{p.name} · {formatMoney(p.price_cents)} · {dayLabel(p.starts_on)} a {dayLabel(p.ends_on)}{p.cancelled_at ? " (cancelado)" : p.starts_on > todayKey ? " (começa depois)" : ""}</span>
                    {p.kind === "plano" && !p.cancelled_at && p.ends_on < todayKey && !activePkgs.some((a) => a.kind === "plano") && <RenewForm id={p.id} label={p.name} />}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {(templates ?? []).length > 0 ? (
            <details className="border-t border-slate-100 pt-2">
              <summary className="cursor-pointer text-sm font-semibold text-coral">+ Vender pacote ou plano</summary>
              <div className="mt-3"><SellForm customerId={c.id} templates={templates ?? []} today={todayKey} /></div>
            </details>
          ) : (
            <p className="hint">Crie seus pacotes e planos em <Link href="/painel/pacotes" className="underline">Pacotes</Link>.</p>
          )}
        </section>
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
        <CustomerForm id={c.id} name={c.name} phone={hasPhone ? c.phone : ""} notes={c.notes ?? ""} birthday={c.birthday ?? ""} noReminders={typeof c.no_reminders === "boolean" ? c.no_reminders : undefined} ex={getSegment(business.business_type).ex} />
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
