"use client";

import { useEffect, useState, useTransition } from "react";
import { getPrepay, informPrepay } from "./actions";
import { pixCopyPaste, type Prepay } from "@/lib/pix";
import { formatMoney, whatsappLink } from "@/lib/format";
import { dateKey, longDayLabel, timeLabel } from "@/lib/time";

/** Reserva que só confirma depois do Pix (cliente que já faltou). O Pix vai direto para o estabelecimento. */
export function PixPayment(props: {
  slug: string;
  initial: Prepay;
  businessName: string;
  businessPhone: string | null;
  timezone: string;
  customerName: string;
  onRestart: () => void;
}) {
  const [p, setP] = useState(props.initial);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const { slug } = props;
  const id = props.initial.id;

  // Voltou do aplicativo do banco: atualiza a situação da reserva
  useEffect(() => {
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      const next = await getPrepay(slug, id).catch(() => null);
      if (next) setP(next);
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [slug, id]);

  const when = `${longDayLabel(dateKey(new Date(p.starts_at), props.timezone))} às ${timeLabel(p.starts_at, props.timezone)}`;
  const amount = p.cents ? formatMoney(p.cents) : null;
  const code = p.pix ? pixCopyPaste({ key: p.pix.key, holder: p.pix.holder, cents: p.cents }) : "";
  const contact = props.businessPhone && whatsappLink(
    props.businessPhone,
    `Olá! Aqui é ${props.customerName || "um cliente"}. Fiz o Pix${amount ? ` de ${amount}` : ""} do meu horário: ${when} (${p.services}). Segue o comprovante.`,
  );

  function inform() {
    setError(null);
    start(async () => {
      const r = await informPrepay(slug, id);
      if (r) setP(r);
      else setError("Não deu para avisar agora. Tente de novo.");
    });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      setError("Não deu para copiar sozinho. Segure o dedo em cima do código para copiar.");
    }
  }

  const confirmed = p.status === "confirmed" || p.status === "done";
  const waiting = p.status === "pending" && p.prepay_status === "awaiting";
  const informed = p.status === "pending" && p.prepay_status === "informed";
  const expired = p.status === "cancelled" && p.prepay_status === "expired";

  const title = confirmed ? "Horário marcado!"
    : waiting ? "Falta só o Pix"
    : informed ? "Aguardando a confirmação"
    : expired ? "O tempo para o Pix acabou"
    : "Este horário foi cancelado";

  return (
    <div className="card space-y-4 text-center">
      <div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full text-2xl ${confirmed ? "bg-emerald-100" : "bg-amber-100"}`}>
        {confirmed ? "✓" : "⏳"}
      </div>
      <h2 className="text-xl font-bold text-navy">{title}</h2>
      <div className="rounded-xl bg-paper p-3 text-left text-sm">
        <p className="font-semibold first-letter:uppercase">{when}</p>
        <p>{p.services}{p.price_cents !== null && <> · {formatMoney(p.price_cents)}</>}</p>
        <p className="text-slate-500">com {p.professional}</p>
      </div>

      {waiting && p.pix && (
        <>
          <p className="text-left text-sm text-slate-600">
            Como houve faltas em horários anteriores, {props.businessName} pede um Pix antes de confirmar.
            O horário fica reservado para você até as <b>{timeLabel(p.due_at, props.timezone)}</b>.
          </p>
          <div className="space-y-3 rounded-xl border border-slate-200 p-3 text-left text-sm">
            <p className="text-center text-2xl font-bold text-navy">{amount ?? "Combine o valor com o estabelecimento"}</p>
            <p>Para: <b>{p.pix.holder}</b><br />Chave: <span className="break-all">{p.pix.key}</span></p>
            <button type="button" className="btn-dark w-full" onClick={copy}>{copied ? "Copiado ✓" : "Copiar código Pix"}</button>
            <p className="select-all break-all rounded-lg bg-paper p-2 text-xs text-slate-500">{code}</p>
            <p className="hint">No aplicativo do seu banco, escolha Pix copia e cola. Confira o nome de quem recebe antes de pagar.</p>
            {p.pix.note && <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">{p.pix.note}</p>}
          </div>
          <button type="button" className="btn-primary w-full py-3 text-base" disabled={busy} onClick={inform}>
            {busy ? "Avisando..." : "Já fiz o Pix"}
          </button>
          <p className="hint">O Pix vai direto para o estabelecimento. O Pontual Agenda não recebe esse valor.</p>
        </>
      )}

      {informed && (
        <>
          <p className="text-sm text-slate-600">
            {props.businessName} vai conferir o Pix e confirmar. Seu horário está guardado até lá.
          </p>
          {contact && <a className="btn-primary w-full py-3" target="_blank" href={contact}>Mandar o comprovante no WhatsApp</a>}
        </>
      )}

      {expired && (
        <>
          <p className="text-sm text-slate-600">
            O horário foi liberado porque o Pix não foi informado a tempo. Se você já pagou, avise aqui: se o horário ainda
            estiver livre, ele volta para você.
          </p>
          <button type="button" className="btn-dark w-full" disabled={busy} onClick={inform}>{busy ? "Avisando..." : "Eu já fiz o Pix"}</button>
          {contact && <a className="btn-ghost w-full" target="_blank" href={contact}>Paguei, falar com {props.businessName}</a>}
        </>
      )}

      {!confirmed && !waiting && !informed && !expired && props.businessPhone && (
        <a className="btn-ghost w-full" target="_blank" href={whatsappLink(props.businessPhone)}>Falar com {props.businessName}</a>
      )}

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <button type="button" className="text-sm text-slate-500 hover:text-navy" onClick={props.onRestart}>
        {waiting ? "Escolher outro horário" : "Marcar outro horário"}
      </button>
    </div>
  );
}
