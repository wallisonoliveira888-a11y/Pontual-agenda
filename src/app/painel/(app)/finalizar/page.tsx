import type { Metadata } from "next";
import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { PlanLock } from "@/components/PlanLock";
import { addDays, dateKey, dayLabel, localToDate, longDayLabel, timeLabel, weekdayName } from "@/lib/time";
import { FinalizeForm, type FinalizeItem } from "./FinalizeForm";
import { activePackagesFor, remainingLabel } from "@/lib/packages";

export const metadata: Metadata = { title: "Finalizar o dia" };

export default async function Page({ searchParams }: PageProps<"/painel/finalizar">) {
  const { supabase, business, modules } = await requireBusiness();
  if (!modules.has("finance")) return <PlanLock module="finance" title="Finalizar o dia" />;
  const tz = business.timezone;
  const { d } = await searchParams;
  const today = dateKey(new Date(), tz);
  const pendentes = d === "pendentes";
  const day = typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : today;

  let query = supabase
    .from("appointments")
    .select("id, professional_id, customer_id, starts_at, services_label, price_cents, customers(name), professionals(name)")
    .eq("business_id", business.id)
    .in("status", ["pending", "confirmed"])
    .order("starts_at");
  if (pendentes) {
    query = query.lt("starts_at", localToDate(today, "00:00", tz).toISOString());
  } else {
    const end = day === today ? new Date().toISOString() : localToDate(addDays(day, 1), "00:00", tz).toISOString();
    query = query.gte("starts_at", localToDate(day, "00:00", tz).toISOString()).lt("starts_at", end);
  }
  const { data } = await query.returns<
    { id: string; customer_id: string | null; starts_at: string; services_label: string; price_cents: number | null; customers: { name: string } | null; professionals: { name: string } | null }[]
  >();

  const packages = await activePackagesFor(supabase, business.packages_enabled, (data ?? []).map((a) => a.customer_id));
  const items: FinalizeItem[] = (data ?? []).map((a) => {
    const pkg = a.customer_id ? packages.get(a.customer_id)?.[0] : undefined;
    const dk = dateKey(new Date(a.starts_at), tz);
    return {
      id: a.id,
      day: dk,
      dayLabel: `${weekdayName(dk, true)} ${dayLabel(dk)}`,
      time: timeLabel(a.starts_at, tz),
      customer: a.customers?.name ?? "Cliente",
      services: a.services_label,
      professional: a.professionals?.name ?? "",
      priceCents: a.price_cents,
      packageLabel: pkg ? `${pkg.name} (${remainingLabel(pkg)})` : undefined,
    };
  });
  const next = pendentes ? "/painel" : business.cash_closing_enabled ? `/painel/caixa?d=${day}` : `/painel?d=${day}`;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-navy">{pendentes ? "Finalizar dias pendentes" : "Finalizar o dia"}</h1>
        <p className="text-sm text-slate-500">
          {pendentes ? "Atendimentos de dias anteriores que ficaram sem baixa." : <span className="first-letter:uppercase inline-block">{longDayLabel(day)}</span>}
          {" "}Todo mundo vem marcado como <b>Veio</b>: desmarque só quem faltou.
        </p>
      </div>
      {items.length === 0 ? (
        <div className="card text-center text-slate-500">
          Nada para finalizar. <Link href="/painel" className="font-semibold text-coral">Voltar para a agenda</Link>
        </div>
      ) : (
        <FinalizeForm items={items} next={next} showProfessional={new Set(data?.map((a) => a.professionals?.name)).size > 1} />
      )}
    </div>
  );
}
