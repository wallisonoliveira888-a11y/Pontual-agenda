import { requireAdmin } from "@/lib/admin";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { accessOf, type Subscription } from "@/lib/subscription";
import { PLANS, getPeriod, getPlan } from "@/lib/plans";
import { formatMoney, formatPhone, whatsappLink } from "@/lib/format";
import type { AdminBusiness, Payment } from "../data";
import { LoadError, StateBadge, fmtDate } from "../ui";
import { AdminForms } from "./AdminForms";
import { getSegment } from "@/lib/segments";

export const dynamic = "force-dynamic";

type AdminAction = { id: string; action: string; detail: string | null; note: string | null; admin_email: string | null; created_at: string };

export default async function Page({ params }: PageProps<"/admin/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const admin = createAdminClient();
  const since = daysAgo(30);
  const [biz, sub, pays, log, pros, appts, appts30, customers] = await Promise.all([
    admin.from("businesses").select("id, name, slug, business_type, phone, owner_id, created_at").eq("id", id).maybeSingle<AdminBusiness>(),
    admin.from("subscriptions").select("*").eq("business_id", id).maybeSingle<Subscription>(),
    admin.from("subscription_payments").select("*").eq("business_id", id).order("created_at", { ascending: false }),
    admin.from("admin_actions").select("*").eq("business_id", id).order("created_at", { ascending: false }).limit(50),
    admin.from("professionals").select("id", { count: "exact", head: true }).eq("business_id", id).eq("active", true),
    admin.from("appointments").select("id", { count: "exact", head: true }).eq("business_id", id),
    admin.from("appointments").select("id", { count: "exact", head: true }).eq("business_id", id).gte("created_at", since),
    admin.from("customers").select("id", { count: "exact", head: true }).eq("business_id", id),
  ]);
  if (biz.error) return <LoadError message={biz.error.message} />;
  const b = biz.data;
  if (!b) notFound();
  const owner = await admin.auth.admin
    .getUserById(b.owner_id)
    .then((r) => r.data)
    .catch(() => null);
  const s = sub.data ?? null;
  const access = accessOf(s);
  const plan = getPlan(s?.plan);
  const period = getPeriod(s?.period);
  const payments = (pays.data ?? []) as Payment[];
  const actions = (log.data ?? []) as AdminAction[];
  const phone = formatPhone(b.phone);
  const autoRenew = s?.mp_preapproval_id && s.mp_preapproval_status === "authorized";

  return (
    <div className="space-y-5">
      <Link href="/admin" className="text-sm text-slate-500 hover:text-navy">← Todos os estabelecimentos</Link>

      <section className="card space-y-1 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold text-navy">{b.name}</h1>
          <StateBadge state={access.state} />
        </div>
        <p className="text-slate-600">
          <a href={`/${b.slug}`} target="_blank" className="underline">/{b.slug}</a> · {getSegment(b.business_type).label} · cadastrado em {fmtDate(b.created_at)}
        </p>
        <p className="text-slate-600">
          Dono: {owner?.user?.email ?? "—"}
          {owner?.user?.last_sign_in_at ? ` · último acesso ${fmtDate(owner.user.last_sign_in_at, true)}` : ""}
        </p>
        {phone && (
          <p className="text-slate-600">
            Telefone: <a href={whatsappLink(b.phone!)} target="_blank" className="underline">{phone}</a>
          </p>
        )}
        <p className="text-slate-600">
          Uso: {pros.count ?? 0} profissional(is) ativo(s) · {customers.count ?? 0} clientes · {appts.count ?? 0} horários ({appts30.count ?? 0} nos últimos 30 dias)
        </p>
      </section>

      <section className="card space-y-1 text-sm">
        <h2 className="font-semibold text-navy">Assinatura agora</h2>
        {!s && <p className="text-slate-500">Sem linha de assinatura (banco antigo). O app não bloqueia; ao liberar um plano ela é criada.</p>}
        {s && (
          <>
            <p>Plano: <b>{plan?.name ?? "nenhum"}</b>{period ? ` (${period.label.toLowerCase()})` : ""}</p>
            <p>Teste grátis até: {fmtDate(s.trial_ends_at)}</p>
            <p>Pago / liberado até: {fmtDate(s.paid_until)}</p>
            <p>Cortesia (grátis para sempre): {s.courtesy ? "sim" : "não"}</p>
            {s.mp_preapproval_id && <p>Cartão com renovação automática: {s.mp_preapproval_status ?? "—"}</p>}
            {access.until && access.state !== "courtesy" && <p className="text-slate-500">Acesso liberado até {fmtDate(access.until)} ({access.daysLeft} dia{access.daysLeft === 1 ? "" : "s"}).</p>}
          </>
        )}
      </section>

      <AdminForms
        businessId={b.id}
        plans={PLANS.map((p) => ({ id: p.id, name: p.name }))}
        currentPlan={s?.plan ?? "profissional"}
        courtesy={Boolean(s?.courtesy)}
        hasPaid={isFuture(s?.paid_until)}
        inTrial={isFuture(s?.trial_ends_at)}
        autoRenew={Boolean(autoRenew)}
      />

      <section className="card text-sm">
        <h2 className="mb-2 font-semibold text-navy">Pagamentos ({formatMoney(payments.reduce((t, p) => t + p.amount_cents, 0)) || "R$ 0,00"})</h2>
        {payments.length === 0 ? (
          <p className="text-slate-500">Nenhum pagamento ainda.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  {fmtDate(p.created_at, true)} · {getPlan(p.plan)?.name ?? p.plan} {getPeriod(p.period)?.label.toLowerCase() ?? p.period}
                  {p.recurring ? " (cartão recorrente)" : ""}
                </span>
                <span className="font-medium">{formatMoney(p.amount_cents)} · até {fmtDate(p.paid_until_after)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card text-sm">
        <h2 className="mb-2 font-semibold text-navy">O que você já fez aqui</h2>
        {log.error ? (
          <p className="text-slate-500">Para guardar este histórico, rode a atualização 8 do banco (008_admin.sql).</p>
        ) : actions.length === 0 ? (
          <p className="text-slate-500">Nada ainda.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {actions.map((a) => (
              <li key={a.id} className="py-2">
                <p>{a.detail}</p>
                <p className="hint">{fmtDate(a.created_at, true)}{a.note ? ` · ${a.note}` : ""}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function daysAgo(days: number) {
  return new Date(Date.now() - days * 86400000).toISOString();
}
function isFuture(d: string | null | undefined) {
  return Boolean(d && new Date(d).getTime() > Date.now());
}
