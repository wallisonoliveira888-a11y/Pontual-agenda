"use client";

import { useState } from "react";
import { CONFIRM_VARIABLES, DEFAULT_CONFIRM_TEXT, SAMPLE_VARS, renderConfirm } from "@/lib/messages";
import { getSegment } from "@/lib/segments";
import type { Business } from "@/lib/types";
import { MessageEditor } from "./MessageEditor";

export type AutoInfo = "on" | "not_configured" | "no_plan";

/** Ajustes > Confirmação pelo WhatsApp: liga/desliga e o texto da mensagem. */
export function ConfirmMessage({ business: b, auto }: { business: Business; auto: AutoInfo }) {
  const [enabled, setEnabled] = useState(b.whatsapp_confirm_enabled !== false);
  const [text, setText] = useState(b.whatsapp_confirm_text?.trim() ? b.whatsapp_confirm_text : DEFAULT_CONFIRM_TEXT);
  const ready = b.whatsapp_confirm_enabled !== undefined; // banco já atualizado?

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
          <MessageEditor
            id="confirm-text" name="whatsapp_confirm_text" value={text} onChange={setText}
            defaultText={DEFAULT_CONFIRM_TEXT} variables={CONFIRM_VARIABLES}
          />
          <div>
            <p className="label">Como o cliente vai receber (exemplo)</p>
            <pre className="whitespace-pre-wrap rounded-lg bg-paper px-3 py-2 font-sans text-sm text-slate-700">
              {renderConfirm(text, { ...SAMPLE_VARS, servico: getSegment(b.business_type).ex.sampleService, estabelecimento: b.name || SAMPLE_VARS.estabelecimento, endereco: b.address ?? "", telefone: SAMPLE_VARS.telefone })}
            </pre>
          </div>
          <div className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600">
            {auto === "on" ? (
              <p>✅ <b>Envio automático ligado.</b> A mensagem sai sozinha pelo WhatsApp do Pontual, com o texto padrão aprovado pelo WhatsApp e os dados do horário. O texto acima vale para o botão. Quando o cliente não tem WhatsApp ou o envio falha, aparece o botão para mandar pelo seu.</p>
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
