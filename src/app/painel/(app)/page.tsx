import type { Metadata } from "next";
import Link from "next/link";
import { requireBusiness } from "@/lib/owner";
import { addDays, dateKey, dayLabel, localToDate, longDayLabel, timeLabel, weekdayName } from "@/lib/time";
import { formatMoney, formatPhone, whatsappLink } from "@/lib/format";
import { redeemLoyalty, removeSale, setAppointmentStatus } from "./actions";
import { loyaltyFor } from "@/lib/loyalty";
import { activePackagesFor, remainingLabel } from "@/lib/packages";
import { siteUrl } from "@/lib/site";
import { reviewRequestText } from "@/lib/reviews";
import { SellButton, type SaleProduct } from "@/components/SellButton";
import type { Professional } from "@/lib/types";
import { DoneButton } from "@/components/DoneButton";
import { paymentLabel, revenueOf } from "@/lib/cash";
import { mapsLink } from "@/lib/address";
import { confirmVars, renderConfirm, renderReminder } from "@/lib/messages";
import { ReminderButton } from "@/components/ReminderButton";
import { remindedAppointments } from "@/lib/reminded";

export const metadata: Metadata = { title: "Agenda" };

type Appt = {
  id: string;
  professional_id: string;
  starts_at: string;
  ends_at: string;
  status: "pending" | "confirmed" | "done" | "no_show" | "cancelled";
  services_label: string;
  price_cents: number | null;
  paid_cents: number | null;
  payment_method: string | null;
  notes: string | null;
  customer_address?: string | null;
  source: string;
  recurring_id: string | null;
  customer_id: string | null;
  customers: { name: string; phone: string; no_reminders?: boolean } | null;
  review_token?: string;
  prepay_status?: "awaiting" | "informed" | "received" | "waived" | "expired" | null;
  prepay_cents?: number | null;
  prepay_due_at?: string | null;
};

type SaleItem = { id: string; appointment_id: string; name: string; qty: number; unit_price_cents: number };

const STATUS: Record<Appt["status"], { label: string; cls: string }> = {
  pending: { label: "Aguardando sua confirmação", cls: "bg-amber-100 text-amber-800" },
  confirmed: { label: "Confirmado", cls: "bg-sky-100 text-sky-800" },
  done: { label: "Concluído", cls: "bg-emerald-100 text-emerald-800" },
  no_show: { label: "Faltou", cls: "bg-red-100 text-red-700" },
  cancelled: { label: "Cancelado", cls: "bg-slate-200 text-slate-600" },
};

function StatusButton({ id, status, label, className, prepay }: { id: string; status: string; label: string; className: string; prepay?: "received" | "waived" }) {
  return (
    <form action={setAppointmentStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      {prepay && <input type="hidden" name="prepay" value={prepay} />}
      <button className={`${className} px-3 py-1.5 text-xs`}>{label}</button>
    </form>
  );
}

export default async function AgendaPage({ searchParams }: PageProps<"/painel">) {
  const { supabase, business, modules } = await requireBusiness();
  const sp = await searchParams;
  const tz = business.timezone;
  const today = dateKey(new Date(), tz);
  const day = typeof sp.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : today;
  const profFilter = typeof sp.p === "string" ? sp.p : "";

  const from = localToDate(day, "00:00", tz).toISOString();
  const to = localToDate(addDays(day, 1), "00:00", tz).toISOString();

  const reviewsOn = business.reviews_enabled === true;
  const SELECT = `id, professional_id, starts_at, ends_at, status, services_label, price_cents, paid_cents, payment_method, notes, source, recurring_id, customer_id, customers(name, phone${business.reminder_enabled ? ", no_reminders" : ""})${reviewsOn ? ", review_token" : ""}${business.prepay_enabled !== undefined ? ", prepay_status, prepay_cents, prepay_due_at" : ""}${business.home_service_mode !== undefined ? ", customer_address" : ""}`;
  const todayStart = localToDate(today, "00:00", tz).toISOString();

  // Tudo em paralelo: só os horários esperam a reserva dos clientes fixos.
  const [{ data: professionals }, [{ data: appts }, { data: pending }], { data: unfinished }] = await Promise.all([
    supabase.from("professionals").select("*").eq("business_id", business.id).order("sort").returns<Professional[]>(),
    supabase.rpc("ensure_recurring").then(() => // reserva os próximos horários dos clientes fixos
      Promise.all([
        supabase
          .from("appointments")
          .select(SELECT)
          .eq("business_id", business.id)
          .gte("starts_at", from)
          .lt("starts_at", to)
          .order("starts_at")
          .returns<Appt[]>(),
        supabase
          .from("appointments")
          .select(SELECT)
          .eq("business_id", business.id)
          .eq("status", "pending")
          .gte("starts_at", new Date().toISOString())
          .order("starts_at")
          .returns<Appt[]>(),
      ]),
    ),
    // Dias anteriores com atendimentos sem baixa (nem concluído, nem falta, nem cancelado)
    business.pending_days_mode === "off"
      ? Promise.resolve({ data: [] as { starts_at: string }[] })
      : supabase
          .from("appointments").select("starts_at")
          .eq("business_id", business.id).in("status", ["pending", "confirmed"])
          .lt("starts_at", todayStart).limit(1000),
  ]);
  // Venda de produtos: itens vendidos nos atendimentos do dia e produtos à venda
  const salesOn = business.sales_enabled === true;
  const dayIds = (appts ?? []).map((a) => a.id);
  const [{ data: saleItems }, { data: saleProducts }] = salesOn
    ? await Promise.all([
        dayIds.length
          ? supabase.from("appointment_products").select("id, appointment_id, name, qty, unit_price_cents").in("appointment_id", dayIds).order("created_at")
          : Promise.resolve({ data: [] as SaleItem[] }),
        supabase.from("products").select("id, name, sale_price_cents, stock_qty").eq("business_id", business.id)
          .eq("active", true).eq("for_sale", true).not("sale_price_cents", "is", null).order("name").returns<SaleProduct[]>(),
      ])
    : [{ data: [] as SaleItem[] }, { data: [] as SaleProduct[] }];
  const doneIds = (appts ?? []).filter((a) => a.status === "done").map((a) => a.id);
  const [{ data: reviewRows }, site] = reviewsOn
    ? await Promise.all([
        doneIds.length ? supabase.from("reviews").select("appointment_id, rating").in("appointment_id", doneIds) : Promise.resolve({ data: [] }),
        siteUrl(),
      ])
    : [{ data: [] }, ""];
  const ratingOf = (id: string) => ((reviewRows ?? []) as { appointment_id: string; rating: number }[]).find((r) => r.appointment_id === id)?.rating;
  const reminded = await remindedAppointments(supabase, business.reminder_enabled, (appts ?? []).filter((a) => a.status === "confirmed").map((a) => a.id));
  const packages = await activePackagesFor(supabase, business.packages_enabled, (appts ?? []).map((a) => a.customer_id));
  const pkgOf = (cid: string | null) => (cid ? packages.get(cid)?.[0] : undefined);
  const loyalty = await loyaltyFor(supabase, business.loyalty_enabled, (appts ?? []).map((a) => a.customer_id));
  const goal = business.loyalty_goal ?? 10;
  const itemsOf = (id: string) => ((saleItems ?? []) as SaleItem[]).filter((i) => i.appointment_id === id);
  const pendingDays = [...new Set((unfinished ?? []).map((a) => dateKey(new Date(a.starts_at), tz)))].sort();

  const profs = professionals ?? [];
  const profName = (id: string) => profs.find((p) => p.id === id)?.name ?? "";
  const list = (appts ?? []).filter((a) => !profFilter || a.professional_id === profFilter);
  const active = list.filter((a) => a.status !== "cancelled");
  const expected = active.filter((a) => a.status !== "no_show").reduce((t, a) => t + (a.price_cents ?? 0), 0);
  const done = active.filter((a) => a.status === "done").reduce((t, a) => t + revenueOf(a), 0);
  const q = (d: string) => `/painel?d=${d}${profFilter ? `&p=${profFilter}` : ""}`;
  const pendingOther = (pending ?? []).filter((a) => dateKey(new Date(a.starts_at), tz) !== day);

  const pendingBanner = pendingDays.length > 0 && (
    <div className="card border-amber-300 bg-amber-50">
      <p className="font-semibold text-amber-900">
        {pendingDays.length === 1
          ? `O dia ${dayLabel(pendingDays[0])} ficou sem finalizar.`
          : `${pendingDays.length} dias ficaram sem finalizar.`}
      </p>
      <p className="mt-1 text-sm text-amber-900">Marque quem veio e quem faltou para o caixa ficar certo.</p>
      <Link href="/painel/finalizar?d=pendentes" className="btn-dark mt-3">Finalizar {pendingDays.length > 1 ? "todos" : "agora"}</Link>
    </div>
  );
  if (business.pending_days_mode === "lock" && pendingDays.length > 0) {
    return <div className="space-y-4">{pendingBanner}<p className="text-sm text-slate-500">A agenda volta a aparecer depois de finalizar os dias pendentes. Você pode mudar isso em Ajustes.</p></div>;
  }
  const canFinalize = modules.has("finance") && day <= today && list.some((a) => (a.status === "confirmed" || a.status === "pending") && new Date(a.starts_at) < new Date());

  return (
    <div className="space-y-5">
      {pendingBanner}
      {sp.bemvindo && (
        <div className="card border-coral/30 bg-coral/5">
          <p className="font-semibold text-navy">Sua agenda está pronta! 🎉</p>
          <p className="mt-1 text-sm text-slate-600">
            Próximos passos: coloque os preços em <Link href="/painel/servicos" className="font-semibold text-coral underline">Serviços</Link>,
            confira seus horários em <Link href="/painel/equipe" className="font-semibold text-coral underline">Equipe</Link> e
            mande seu link para os clientes (em <Link href="/painel/ajustes" className="font-semibold text-coral underline">Ajustes</Link>).
          </p>
        </div>
      )}

      {pendingOther.length > 0 && (
        <div className="card border-amber-300 bg-amber-50">
          <p className="font-semibold text-amber-900">{pendingOther.length} pedido(s) aguardando sua confirmação</p>
          <ul className="mt-2 space-y-1 text-sm">
            {pendingOther.slice(0, 5).map((a) => {
              const d = dateKey(new Date(a.starts_at), tz);
              return (
                <li key={a.id}>
                  <Link href={q(d)} className="text-amber-900 underline">
                    {weekdayName(d, true)} {dayLabel(d)} às {timeLabel(a.starts_at, tz)}: {a.customers?.name} ({a.services_label})
                    {a.prepay_status === "awaiting" && " · esperando o Pix"}
                    {a.prepay_status === "informed" && " · avisou que fez o Pix"}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold first-letter:uppercase text-navy">{day === today ? "Hoje" : longDayLabel(day)}</h1>
          {day === today && <p className="text-sm first-letter:uppercase text-slate-500">{longDayLabel(day)}</p>}
        </div>
        <Link href={`/painel/novo?d=${day}`} className="btn-primary">+ Novo horário</Link>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Link href={q(addDays(day, -1))} className="btn-ghost px-3 py-2" aria-label="Dia anterior">‹</Link>
        {day !== today && <Link href={q(today)} className="btn-ghost px-3 py-2">Hoje</Link>}
        <Link href={q(addDays(day, 1))} className="btn-ghost px-3 py-2" aria-label="Próximo dia">›</Link>
        <form action="/painel" className="flex items-center gap-2">
          {profFilter && <input type="hidden" name="p" value={profFilter} />}
          <input type="date" name="d" defaultValue={day} className="input w-auto py-2 text-sm" />
          <button className="btn-ghost px-3 py-2">Ir</button>
        </form>
        {profs.length > 1 && (
          <div className="flex flex-wrap gap-1">
            <Link href={`/painel?d=${day}`} className={`rounded-full px-3 py-1.5 text-xs font-medium ${!profFilter ? "bg-navy text-white" : "bg-white text-slate-600 border border-slate-200"}`}>Todos</Link>
            {profs.map((p) => (
              <Link key={p.id} href={`/painel?d=${day}&p=${p.id}`} className={`rounded-full px-3 py-1.5 text-xs font-medium ${profFilter === p.id ? "bg-navy text-white" : "bg-white text-slate-600 border border-slate-200"}`}>
                {p.name}
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="card p-3"><p className="text-2xl font-bold text-navy">{active.length}</p><p className="hint">atendimentos</p></div>
        <div className="card p-3"><p className="text-lg font-bold text-navy">{formatMoney(expected) || "R$ 0,00"}</p><p className="hint">previsto</p></div>
        <div className="card p-3"><p className="text-lg font-bold text-emerald-700">{formatMoney(done) || "R$ 0,00"}</p><p className="hint">concluído</p></div>
      </div>

      {list.length === 0 ? (
        <div className="card py-10 text-center text-slate-500">
          Nenhum horário marcado para este dia.
        </div>
      ) : (
        <ul className="space-y-3">
          {list.map((a) => {
            const st = STATUS[a.status];
            const phone = a.customers?.phone ?? "";
            const waitingPix = a.status === "pending" && (a.prepay_status === "awaiting" || a.prepay_status === "informed");
            const pixAmount = a.prepay_cents ? ` de ${formatMoney(a.prepay_cents)}` : "";
            const hasPhone = /^\d{8,}$/.test(phone);
            return (
              <li key={a.id} className={`card ${a.status === "cancelled" ? "opacity-60" : ""}`}>
                <div className="flex items-start gap-3">
                  <div className="w-14 shrink-0 text-center">
                    <p className="text-lg font-bold text-navy">{timeLabel(a.starts_at, tz)}</p>
                    <p className="hint">{timeLabel(a.ends_at, tz)}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {a.customer_id ? (
                        <Link href={`/painel/clientes/${a.customer_id}`} className="font-semibold hover:underline">{a.customers?.name ?? "Cliente"}</Link>
                      ) : (
                        <p className="font-semibold">Cliente</p>
                      )}
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${st.cls}`}>{st.label}</span>
                      {a.prepay_status === "received" && a.status !== "cancelled" && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">Pix{pixAmount} recebido antes</span>
                      )}
                      {a.prepay_status === "expired" && a.status === "cancelled" && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">Não fez o Pix no prazo</span>
                      )}
                      {a.customer_id && loyalty.has(a.customer_id) && a.status !== "cancelled" && (
                        (loyalty.get(a.customer_id)?.stamps ?? 0) >= goal ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">🎁 Tem prêmio</span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600" title="Selos do cartão fidelidade">⭐ {loyalty.get(a.customer_id)?.stamps ?? 0}/{goal}</span>
                        )
                      )}
                      {pkgOf(a.customer_id) && a.status !== "cancelled" && (
                        <Link href={`/painel/clientes/${a.customer_id}`} className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-medium text-violet-800">
                          📦 {pkgOf(a.customer_id)!.name} · {remainingLabel(pkgOf(a.customer_id)!)}
                        </Link>
                      )}
                      {a.recurring_id && (
                        <Link href="/painel/fixos" className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-medium text-violet-800">🔁 Fixo</Link>
                      )}
                    </div>
                    <p className="text-sm text-slate-600">
                      {a.services_label}
                      {a.status === "done" && (a.paid_cents !== null || a.price_cents !== null) ? (
                        <> · {formatMoney(revenueOf(a))}{a.payment_method && <> ({paymentLabel(a.payment_method)})</>}</>
                      ) : (
                        a.price_cents !== null && <> · {formatMoney(a.price_cents)}</>
                      )}
                      {profs.length > 1 && <> · com {profName(a.professional_id)}</>}
                    </p>
                    {a.customer_address && (
                      <p className="mt-0.5 text-sm text-slate-700">
                        🏠 {a.customer_address}{" "}
                        <a href={mapsLink(a.customer_address)} target="_blank" rel="noreferrer" className="whitespace-nowrap font-medium text-sky-700 hover:underline">Abrir no mapa</a>
                      </p>
                    )}
                    {hasPhone && (
                      <p className="flex flex-wrap gap-x-4 gap-y-1">
                        <a href={whatsappLink(phone)} target="_blank" className="text-sm text-emerald-700 hover:underline">
                          WhatsApp {formatPhone(phone)}
                        </a>
                        {a.status === "confirmed" && business.whatsapp_confirm_enabled !== false && (
                          <a
                            target="_blank"
                            className="text-sm text-emerald-700 hover:underline"
                            href={whatsappLink(phone, renderConfirm(business.whatsapp_confirm_text, confirmVars({
                              customerName: a.customers?.name ?? "", startsAt: a.starts_at, timezone: tz,
                              services: a.services_label, professional: profName(a.professional_id),
                              businessName: business.name, address: business.address, phone: business.phone, customerAddress: a.customer_address,
                            })))}
                          >
                            📩 Enviar confirmação
                          </a>
                        )}
                        {business.reminder_enabled && !a.customers?.no_reminders && a.status === "confirmed" && new Date(a.starts_at) > new Date() && (
                          <ReminderButton
                            kind="appointment" id={a.id} done={reminded.has(a.id)}
                            href={whatsappLink(phone, renderReminder(business.reminder_text, confirmVars({
                              customerName: a.customers?.name ?? "", startsAt: a.starts_at, timezone: tz,
                              services: a.services_label, professional: profName(a.professional_id),
                              businessName: business.name, address: business.address, phone: business.phone, customerAddress: a.customer_address,
                            })))}
                          />
                        )}
                        {reviewsOn && a.status === "done" && a.review_token && (
                          ratingOf(a.id) ? (
                            <span className="text-sm text-amber-600" title="Nota que o cliente deu">{"★".repeat(ratingOf(a.id)!)} avaliou</span>
                          ) : (
                            <a
                              target="_blank"
                              className="text-sm text-amber-700 hover:underline"
                              href={whatsappLink(phone, reviewRequestText(a.customers?.name ?? "", business.name, `${site}/avaliar/${a.review_token}`))}
                            >
                              ⭐ Pedir avaliação
                            </a>
                          )
                        )}
                      </p>
                    )}
                    {itemsOf(a.id).length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-sm text-slate-600">
                        {itemsOf(a.id).map((i) => (
                          <li key={i.id} className="flex items-center gap-2">
                            <span>🛍 {i.name}{i.qty > 1 && <> × {i.qty}</>} · {formatMoney(i.qty * i.unit_price_cents)}</span>
                            {(a.status === "confirmed" || a.status === "done") && (
                              <form action={removeSale}>
                                <input type="hidden" name="id" value={i.id} />
                                <button className="text-xs text-slate-400 hover:text-red-600" aria-label={`Tirar ${i.name}`}>tirar</button>
                              </form>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                    {a.customer_id && (loyalty.get(a.customer_id)?.stamps ?? 0) >= goal && (a.status === "confirmed" || a.status === "done") && (
                      <form action={redeemLoyalty} className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                        <input type="hidden" name="customer_id" value={a.customer_id} />
                        <input type="hidden" name="appointment_id" value={a.id} />
                        <span>Completou o cartão: <b>{business.loyalty_reward}</b></span>
                        <button className="rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-600">Usar prêmio agora</button>
                      </form>
                    )}
                    {a.notes && <p className="mt-1 text-sm italic text-slate-500">“{a.notes}”</p>}
                    {waitingPix && (
                      <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                        {a.prepay_status === "informed"
                          ? <>O cliente avisou que <b>fez o Pix{pixAmount}</b>. Confira no seu banco antes de confirmar.</>
                          : <>Esperando o cliente fazer o <b>Pix{pixAmount}</b>{a.prepay_due_at && <> até {timeLabel(a.prepay_due_at, tz)}</>}. Depois disso o horário é liberado.</>}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {waitingPix && (
                        <>
                          <StatusButton id={a.id} status="confirmed" prepay="received" label="Recebi o Pix, confirmar" className="btn-primary" />
                          <StatusButton id={a.id} status="confirmed" prepay="waived" label="Aceitar sem Pix" className="btn-ghost" />
                          <StatusButton id={a.id} status="cancelled" label="Recusar" className="btn-danger" />
                        </>
                      )}
                      {a.status === "pending" && !waitingPix && (
                        <>
                          <StatusButton id={a.id} status="confirmed" label="Aceitar" className="btn-primary" />
                          <StatusButton id={a.id} status="cancelled" label="Recusar" className="btn-danger" />
                        </>
                      )}
                      {a.status === "confirmed" && (
                        <>
                          {business.ask_payment || pkgOf(a.customer_id) ? (
                            <DoneButton id={a.id} priceCents={a.price_cents} prepaidCents={a.prepay_status === "received" ? a.prepay_cents : null} packageLabel={pkgOf(a.customer_id) ? `${pkgOf(a.customer_id)!.name} (${remainingLabel(pkgOf(a.customer_id)!)})` : undefined} />
                          ) : (
                            <StatusButton id={a.id} status="done" label="✓ Concluir" className="btn-dark" />
                          )}
                          <StatusButton id={a.id} status="no_show" label="Faltou" className="btn-ghost" />
                          <StatusButton id={a.id} status="cancelled" label={a.recurring_id ? "Pular esta data" : "Cancelar"} className="btn-danger" />
                          {!a.recurring_id && a.customers && (
                            <Link
                              className="btn-ghost px-3 py-1.5 text-xs"
                              href={`/painel/fixos?${new URLSearchParams({
                                nome: a.customers.name,
                                tel: /^\d{8,}$/.test(a.customers.phone) ? a.customers.phone : "",
                                prof: a.professional_id,
                                data: dateKey(new Date(a.starts_at), tz),
                                hora: timeLabel(a.starts_at, tz),
                                appt: a.id,
                              })}#novo`}
                            >
                              🔁 Tornar fixo
                            </Link>
                          )}
                        </>
                      )}
                      {salesOn && (saleProducts ?? []).length > 0 && (a.status === "confirmed" || a.status === "done") && (
                        <SellButton appointmentId={a.id} products={saleProducts ?? []} />
                      )}
                      {(a.status === "done" || a.status === "no_show" || a.status === "cancelled") && (
                        <StatusButton id={a.id} status="confirmed" label="Desfazer" className="btn-ghost" />
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {canFinalize && (
        <div className="card flex flex-wrap items-center justify-between gap-3 bg-navy text-white">
          <p className="text-sm">Acabou o expediente? Dê baixa em todos de uma vez.</p>
          <Link href={`/painel/finalizar?d=${day}`} className="btn-primary">Finalizar o dia</Link>
        </div>
      )}
    </div>
  );
}
