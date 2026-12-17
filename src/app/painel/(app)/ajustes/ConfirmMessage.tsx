"use client";

import { useRef, useState } from "react";
import { CONFIRM_TEXT_MAX, CONFIRM_VARIABLES, DEFAULT_CONFIRM_TEXT, SAMPLE_VARS, renderConfirm } from "@/lib/messages";
import { getSegment } from "@/lib/segments";
import type { Business } from "@/lib/types";

export type AutoInfo = "on" | "not_configured" | "no_plan";

/** Ajustes > Confirmação pelo WhatsApp: liga/desliga e o texto da mensagem. */
export function ConfirmMessage({ business: b, auto }: { business: Business; auto: AutoInfo }) {
  const [enabled, setEnabled] = useState(b.whatsapp_confirm_enabled !== false);
  const [text, setText] = useState(b.whatsapp_confirm_text?.trim() ? b.whatsapp_confirm_text : DEFAULT_CONFIRM_TEXT);
  const box = useRef<HTMLTextAreaElement>(null);
  const ready = b.whatsapp_confirm_enabled !== undefined; // banco já atualizado?

  function insert(key: string) {
    const el = box.current;
    const tag = `{${key}}`;
    if (!el) return setText((t) => t + tag);
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const next = (text.slice(0, start) + tag + text.slice(end)).slice(0, CONFIRM_TEXT_MAX);
    setText(next);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(start + tag.length, start + tag.length); });
  }

  return (
    <section className="card space-y-4">
      <h2 className="font-semibold text-navy">Confirmação pelo WhatsApp</h2>
      {!ready && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Falta atualizar o banco de dados para salvar esta parte. Por enquanto vale o texto padrão.
        </p>
      )}
      <label className="flex items-start gap-3">
        <input type="checkbox" name="whatsapp_confirm_enabled" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="mt-1 h-4 w-4 accent-coral" />
        <span className="text-sm">
          <span className="font-semibold">Mandar confirmação quando um horário for marcado</span><br />
          <span className="text-slate-500">Vale para o horário marcado pelo cliente no link e por você aqui no painel.</span>
        </span>
      </label>

      {enabled && (
        <>
          <div>
            <label className="label" htmlFor="confirm-text">Mensagem</label>
            <textarea
              id="confirm-text" ref={box} name="whatsapp_confirm_text" rows={8} maxLength={CONFIRM_TEXT_MAX}
              value={text} onChange={(e) => setText(e.target.value)} className="input font-normal"
            />
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="hint mr-1">Inserir:</span>
              {CONFIRM_VARIABLES.map(([key, label]) => (
                <button key={key} type="button" onClick={() => insert(key)} title={label}
                  className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs hover:border-navy">
                  {label}
                </button>
              ))}
              {text !== DEFAULT_CONFIRM_TEXT && (
                <button type="button" onClick={() => setText(DEFAULT_CONFIRM_TEXT)} className="ml-auto text-xs font-medium text-coral underline">
                  Voltar ao texto padrão
                </button>
              )}
            </div>
            <p className="hint mt-1">As palavras entre chaves, como {"{nome}"} e {"{hora}"}, viram os dados de cada cliente.</p>
          </div>
          <div>
            <p className="label">Como o cliente vai receber (exemplo)</p>
            <pre className="whitespace-pre-wrap rounded-lg bg-paper px-3 py-2 font-sans text-sm text-slate-700">
              {renderConfirm(text, { ...SAMPLE_VARS, servico: getSegment(b.business_type).ex.sampleService, estabelecimento: b.name || SAMPLE_VARS.estabelecimento, endereco: b.address ?? "", telefone: SAMPLE_VARS.telefone })}
            </pre>
          </div>
          <div className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600">
            {auto === "on" ? (
              <p>✅ <b>Envio automático ligado.</b> A mensagem sai sozinha pelo WhatsApp do Pontual. Quando o cliente não tem WhatsApp ou o envio falha, aparece o botão para mandar pelo seu.</p>
            ) : auto === "no_plan" ? (
              <p>O envio automático não faz parte do seu plano. Depois de marcar um horário aparece o botão <b>Enviar confirmação</b>, que abre o seu WhatsApp com a mensagem pronta.</p>
            ) : (
              <p>O envio automático começa a funcionar em breve. Até lá, depois de marcar um horário aparece o botão <b>Enviar confirmação</b>, que abre o seu WhatsApp com a mensagem pronta. Ele também aparece em cada horário da agenda.</p>
            )}
          </div>
        </>
      )}
      {!enabled && <input type="hidden" name="whatsapp_confirm_text" value={text} />}
    </section>
  );
}
