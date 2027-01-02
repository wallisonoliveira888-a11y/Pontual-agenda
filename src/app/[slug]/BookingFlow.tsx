"use client";

import { stampDots } from "@/lib/loyalty";
import { useEffect, useState, useTransition } from "react";
import { bookAppointment, getPrepay, publicSlots, type BookResult } from "./actions";
import { PixPayment } from "./PixPayment";
import type { Prepay } from "@/lib/pix";
import type { Combo, HomeServiceMode, Service } from "@/lib/types";
import { ADDRESS_MAX, cleanAddress } from "@/lib/address";
import { summarize } from "@/lib/slots";
import { formatDuration, formatMoney, whatsappLink } from "@/lib/format";
import { addDays, dayLabel, longDayLabel, timeLabel, weekday, weekdayName } from "@/lib/time";

type Prof = { id: string; name: string; weekdays: number[] };
type Step = "services" | "professional" | "time" | "details" | "done";

const STORAGE_KEY = "pontual:cliente";

function maskPhone(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** Nome, telefone e endereço salvos da última vez (para o cliente não digitar de novo). */
function readSaved(): { name: string; phone: string; address: string } {
  const empty = { name: "", phone: "", address: "" };
  if (typeof window === "undefined") return empty;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    return { name: saved?.name ?? "", phone: saved?.phone ?? "", address: saved?.address ?? "" };
  } catch {
    return empty;
  }
}

function googleCalendarLink(title: string, start: string, end: string, details: string, location: string | null) {
  const f = (s: string) => new Date(s).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const p = new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${f(start)}/${f(end)}`, details, ...(location ? { location } : {}) });
  return `https://calendar.google.com/calendar/render?${p}`;
}

export function BookingFlow(props: {
  slug: string;
  businessName: string;
  businessPhone: string | null;
  timezone: string;
  mode: "auto" | "approval" | "off";
  services: Service[];
  combos: Combo[];
  professionals: Prof[];
  openWeekdays: number[];
  today: string;
  maxDays: number;
  /** Pergunta a mais do ramo (ex.: veículo e placa no automotivo) */
  extra?: { label: string; placeholder: string } | null;
  /** Atendimento a domicílio: desligado, só a domicílio, ou o cliente escolhe */
  homeMode: HomeServiceMode;
  businessAddress: string | null;
}) {
  const [step, setStep] = useState<Step>("services");
  const [selected, setSelected] = useState<string[]>([]);
  const [professionalId, setProfessionalId] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [slots, setSlots] = useState<{ times: string[]; nextDate: string | null } | null>(null);
  const [name, setName] = useState(() => readSaved().name);
  const [phone, setPhone] = useState(() => readSaved().phone);
  const [extra, setExtra] = useState("");
  const [address, setAddress] = useState(() => readSaved().address);
  const [place, setPlace] = useState<"shop" | "home" | null>(props.homeMode === "both" ? null : props.homeMode === "only" ? "home" : "shop");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Extract<BookResult, { ok: true }> | null>(null);
  const [prepay, setPrepay] = useState<Prepay | null>(null);
  const [loadingSlots, startSlots] = useTransition();
  const [booking, startBooking] = useTransition();

  const chooseProfessional = props.professionals.length > 1;
  const chosen = props.services.filter((s) => selected.includes(s.id));
  const summary = chosen.length ? summarize(chosen, props.combos) : null;
  const prof = props.professionals.find((p) => p.id === professionalId);
  const weekdays = prof ? prof.weekdays : props.openWeekdays;
  const days = Array.from({ length: Math.min(props.maxDays + 1, 60) }, (_, i) => addDays(props.today, i));

  // Reserva esperando o Pix: continua aqui mesmo se o celular recarregar a página ao voltar do banco
  const prepayKey = `pontual:pix:${props.slug}`;
  const { slug } = props;
  useEffect(() => {
    let id: string | null = null;
    try { id = localStorage.getItem(prepayKey); } catch {}
    if (!id) return;
    getPrepay(slug, id).then((p) => {
      const open = p && new Date(p.starts_at) > new Date() && (p.status === "pending" || p.status === "confirmed" || p.prepay_status === "expired");
      if (open) setPrepay(p);
      if (!open || p.status === "confirmed") {
        try { localStorage.removeItem(prepayKey); } catch {}
      }
    }).catch(() => {});
  }, [slug, prepayKey]);

  function restart() {
    try { localStorage.removeItem(prepayKey); } catch {}
    setPrepay(null);
    setSelected([]);
    setDate(null);
    setTime(null);
    setResult(null);
    setStep("services");
  }

  function pickDate(d: string) {
    setDate(d);
    setTime(null);
    setSlots(null);
    startSlots(async () => {
      setSlots(await publicSlots(props.slug, d, selected, professionalId));
    });
  }

  function goToTime() {
    setStep("time");
    const first = days.find((d) => weekdays.includes(weekday(d)));
    if (first) pickDate(date && weekdays.includes(weekday(date)) ? date : first);
  }

  function confirm() {
    setError(null);
    if (name.trim().length < 2) return setError("Informe seu nome.");
    if (phone.replace(/\D/g, "").length < 10) return setError("Informe seu WhatsApp com DDD.");
    if (props.extra && extra.trim().length < 2) return setError(`Informe: ${props.extra.label.toLowerCase()}.`);
    if (!place) return setError("Escolha onde vai ser o atendimento.");
    if (place === "home" && !cleanAddress(address)) return setError("Informe o endereço completo, com número e bairro.");
    startBooking(async () => {
      const r = await bookAppointment({
        slug: props.slug, date: date!, time: time!, serviceIds: selected, professionalId, name, phone,
        extra: props.extra ? extra.trim() : undefined,
        address: place === "home" ? address : undefined,
      });
      if (!r.ok) {
        setError(r.error);
        return;
      }
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ name, phone, address: place === "home" ? address.trim() : readSaved().address })); } catch {}
      if (r.prepay) {
        try { localStorage.setItem(prepayKey, r.prepay.id); } catch {}
        setPrepay(r.prepay);
        return;
      }
      setResult(r);
      setStep("done");
    });
  }

  const back = (to: Step) => (
    <button type="button" onClick={() => { setError(null); setStep(to); }} className="text-sm text-slate-500 hover:text-navy">‹ Voltar</button>
  );

  // ---------------- Pix antecipado (cliente que já faltou) ----------------
  if (prepay) {
    return (
      <PixPayment
        key={prepay.id} slug={props.slug} initial={prepay} businessName={props.businessName}
        businessPhone={props.businessPhone} timezone={props.timezone} customerName={name.trim()} onRestart={restart}
      />
    );
  }

  // ---------------- Concluído ----------------
  if (step === "done" && result) {
    const pending = result.status === "pending";
    return (
      <div className="card space-y-4 text-center">
        <div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full text-2xl ${pending ? "bg-amber-100" : "bg-emerald-100"}`}>
          {pending ? "⏳" : "✓"}
        </div>
        <div>
          <h2 className="text-xl font-bold text-navy">{pending ? "Pedido enviado!" : "Horário marcado!"}</h2>
          {pending && <p className="mt-1 text-sm text-slate-500">O estabelecimento vai confirmar seu horário.</p>}
        </div>
        <div className="rounded-xl bg-paper p-3 text-left text-sm">
          <p className="font-semibold first-letter:uppercase">{longDayLabel(date!)} às {timeLabel(result.startsAt, props.timezone)}</p>
          <p>{result.services}{result.priceCents !== null && <> · {formatMoney(result.priceCents)}</>}</p>
          <p className="text-slate-500">com {result.professional}</p>
          {place === "home" && <p className="mt-1">🏠 No seu endereço: {address.trim()}</p>}
        </div>
        {result.loyalty && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-semibold">Cartão fidelidade</p>
            <p className="mt-1 text-lg tracking-widest">{stampDots(result.loyalty.stamps, result.loyalty.goal)}</p>
            <p>
              {result.loyalty.stamps >= result.loyalty.goal
                ? <>Você completou o cartão e ganhou: <b>{result.loyalty.reward}</b>! Avise no atendimento.</>
                : <>Você tem {result.loyalty.stamps} de {result.loyalty.goal} selos. Ao completar, ganha: <b>{result.loyalty.reward}</b>.</>}
            </p>
          </div>
        )}
        <div className="flex flex-col gap-2">
          <a
            className="btn-ghost" target="_blank"
            href={googleCalendarLink(`${result.services} - ${props.businessName}`, result.startsAt, result.endsAt, `Com ${result.professional}`, place === "home" ? address.trim() : props.businessAddress)}
          >
            Salvar na minha agenda
          </a>
          {props.businessPhone && (
            <a className="btn-ghost" target="_blank" href={whatsappLink(props.businessPhone)}>Falar com {props.businessName}</a>
          )}
          <button
            type="button" className="text-sm text-slate-500 hover:text-navy"
            onClick={restart}
          >
            Marcar outro horário
          </button>
        </div>
      </div>
    );
  }

  // ---------------- Serviços ----------------
  if (step === "services") {
    return (
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-navy">Escolha os serviços</h2>
        <ul className="space-y-2">
          {props.services.map((s) => {
            const on = selected.includes(s.id);
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setSelected(on ? selected.filter((x) => x !== s.id) : [...selected, s.id])}
                  className={`flex w-full items-center justify-between rounded-2xl border-2 bg-white px-4 py-3 text-left transition ${on ? "border-coral" : "border-transparent shadow-sm"}`}
                >
                  <span>
                    <span className="block font-semibold">{s.name}</span>
                    <span className="text-sm text-slate-500">{formatDuration(s.duration_min)}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="text-sm font-medium">{s.price_cents !== null ? formatMoney(s.price_cents) : <span className="text-slate-400">preço no local</span>}</span>
                    <span className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-sm ${on ? "border-coral bg-coral text-white" : "border-slate-300"}`}>{on && "✓"}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {summary && (
          <div className="card flex items-center justify-between">
            <div className="text-sm">
              <p className="font-semibold">{summary.label}</p>
              <p className="text-slate-500">{formatDuration(summary.duration)}{summary.price !== null && <> · {formatMoney(summary.price)}</>}</p>
            </div>
            <button type="button" className="btn-primary" onClick={() => (chooseProfessional ? setStep("professional") : goToTime())}>
              Continuar
            </button>
          </div>
        )}
      </div>
    );
  }

  // ---------------- Profissional ----------------
  if (step === "professional") {
    return (
      <div className="space-y-4">
        {back("services")}
        <h2 className="text-lg font-semibold text-navy">Com quem?</h2>
        <ul className="grid grid-cols-2 gap-2">
          {[{ id: null, name: "Sem preferência" } as { id: string | null; name: string }, ...props.professionals].map((p) => (
            <li key={p.id ?? "any"}>
              <button
                type="button"
                onClick={() => { setProfessionalId(p.id); setDate(null); goToTimeWith(p.id); }}
                className={`flex w-full flex-col items-center gap-2 rounded-2xl border-2 bg-white px-3 py-4 ${professionalId === p.id ? "border-coral" : "border-transparent shadow-sm"}`}
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-navy text-lg font-bold text-white">
                  {p.id ? p.name.charAt(0).toUpperCase() : "★"}
                </span>
                <span className="text-sm font-semibold">{p.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  function goToTimeWith(id: string | null) {
    const wd = id ? props.professionals.find((p) => p.id === id)?.weekdays ?? [] : props.openWeekdays;
    setStep("time");
    const first = days.find((d) => wd.includes(weekday(d)));
    if (first) {
      setDate(first);
      setTime(null);
      setSlots(null);
      startSlots(async () => setSlots(await publicSlots(props.slug, first, selected, id)));
    }
  }

  // ---------------- Data e horário ----------------
  if (step === "time") {
    return (
      <div className="space-y-4">
        {back(chooseProfessional ? "professional" : "services")}
        <h2 className="text-lg font-semibold text-navy">Escolha o dia e horário</h2>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {days.map((d) => {
            const open = weekdays.includes(weekday(d));
            const on = d === date;
            return (
              <button
                type="button" key={d} disabled={!open} onClick={() => pickDate(d)}
                className={`flex min-w-14 flex-col items-center rounded-xl border-2 px-2 py-2 text-sm ${on ? "border-coral bg-coral text-white" : "border-transparent bg-white shadow-sm"} disabled:opacity-35 disabled:shadow-none`}
              >
                <span className="text-xs capitalize">{d === props.today ? "hoje" : weekdayName(d, true)}</span>
                <span className="font-bold">{dayLabel(d).split(" ")[0]}</span>
                <span className="text-[11px]">{dayLabel(d).split(" ")[1]}</span>
              </button>
            );
          })}
        </div>

        {date && (
          <div className="card">
            <p className="mb-3 text-sm font-medium first-letter:uppercase text-slate-600">{longDayLabel(date)}</p>
            {loadingSlots || !slots ? (
              <p className="text-sm text-slate-500">Buscando horários...</p>
            ) : slots.times.length === 0 ? (
              <div className="text-sm text-slate-600">
                <p>Não há horários livres nesse dia.</p>
                {slots.nextDate && (
                  <button type="button" className="btn-dark mt-3" onClick={() => pickDate(slots.nextDate!)}>
                    Ver próximo dia livre: {weekdayName(slots.nextDate, true)} {dayLabel(slots.nextDate)}
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {slots.times.map((t) => (
                  <button
                    type="button" key={t} onClick={() => setTime(t)}
                    className={`rounded-lg border py-2 text-sm font-semibold ${time === t ? "border-coral bg-coral text-white" : "border-slate-200 hover:border-navy"}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {time && (
          <button type="button" className="btn-primary w-full py-3" onClick={() => setStep("details")}>
            Continuar com {time}
          </button>
        )}
      </div>
    );
  }

  // ---------------- Seus dados ----------------
  return (
    <div className="space-y-4">
      {back("time")}
      <h2 className="text-lg font-semibold text-navy">Seus dados</h2>
      <div className="card space-y-1 text-sm">
        <p className="font-semibold first-letter:uppercase">{longDayLabel(date!)} às {time}</p>
        <p>{summary?.label} · {formatDuration(summary?.duration ?? 0)}</p>
        {prof && <p className="text-slate-500">com {prof.name}</p>}
        {summary?.price !== null && summary?.price !== undefined && <p className="font-semibold">{formatMoney(summary.price)}</p>}
      </div>
      <div className="card space-y-3">
        <div>
          <label className="label" htmlFor="nome">Seu nome</label>
          <input id="nome" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </div>
        <div>
          <label className="label" htmlFor="fone">WhatsApp</label>
          <input
            id="fone" className="input" inputMode="tel" autoComplete="tel" placeholder="(41) 99999-9999"
            value={maskPhone(phone)} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
          />
          <p className="hint mt-1">Para avisos sobre o seu horário. Não precisa criar conta.</p>
        </div>
        {props.extra && (
          <div>
            <label className="label" htmlFor="extra">{props.extra.label}</label>
            <input id="extra" className="input" maxLength={120} placeholder={props.extra.placeholder} value={extra} onChange={(e) => setExtra(e.target.value)} />
          </div>
        )}
        {props.homeMode === "both" && (
          <fieldset>
            <legend className="label">Onde vai ser o atendimento?</legend>
            <div className="grid grid-cols-2 gap-2">
              {([["shop", "No estabelecimento"], ["home", "No meu endereço"]] as const).map(([value, label]) => (
                <label key={value} className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 p-3 text-sm font-semibold has-[:checked]:border-coral has-[:checked]:bg-coral/5">
                  <input type="radio" name="onde" checked={place === value} onChange={() => setPlace(value)} className="accent-coral" />
                  {label}
                </label>
              ))}
            </div>
            {place === "shop" && props.businessAddress && <p className="hint mt-1">{props.businessAddress}</p>}
          </fieldset>
        )}
        {place === "home" && (
          <div>
            <label className="label" htmlFor="endereco">Endereço para o atendimento</label>
            <textarea
              id="endereco" className="input" rows={2} maxLength={ADDRESS_MAX} autoComplete="street-address"
              placeholder="Rua, número, bairro, cidade" value={address} onChange={(e) => setAddress(e.target.value)}
            />
            <p className="hint mt-1">O atendimento é feito aí. Se precisar, coloque complemento ou ponto de referência.</p>
          </div>
        )}
      </div>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <button type="button" className="btn-primary w-full py-3 text-base" disabled={booking} onClick={confirm}>
        {booking ? "Confirmando..." : props.mode === "approval" ? "Enviar pedido" : "Confirmar agendamento"}
      </button>
      <p className="text-center text-xs text-slate-500">
        Ao confirmar, você concorda que {props.businessName} use seu nome{place === "home" ? ", WhatsApp e endereço" : " e WhatsApp"} para cuidar deste agendamento e
        mandar mensagens sobre ele, como confirmação e lembretes. Veja a{" "}
        <a href="/privacidade#clientes" target="_blank" className="underline">Política de Privacidade</a>.
      </p>
    </div>
  );
}
