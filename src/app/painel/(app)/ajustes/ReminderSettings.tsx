"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CONFIRM_VARIABLES, DEFAULT_REMINDER_TEXT, DEFAULT_RETURN_TEXT, RETURN_VARIABLES, SAMPLE_VARS, renderReminder, renderReturn,
} from "@/lib/messages";
import { REMINDER_OPTIONS, RETURN_DAY_OPTIONS, reminderLabel } from "@/lib/reminders";
import { getSegment } from "@/lib/segments";
import type { Business } from "@/lib/types";
import type { AutoInfo } from "./ConfirmMessage";
import { MessageEditor } from "./MessageEditor";

function Preview({ text }: { text: string }) {
  return (
    <div>
      <p className="label">Como o cliente vai receber (exemplo)</p>
      <pre className="whitespace-pre-wrap rounded-lg bg-paper px-3 py-2 font-sans text-sm text-slate-700">{text}</pre>
    </div>
  );
}

/** Ajustes > Lembretes pelo WhatsApp: antes do horário e para voltar. */
export function ReminderSettings({ business: b, auto, link }: { business: Business; auto: AutoInfo; link: string }) {
  const [on, setOn] = useState(b.reminder_enabled === true);
  const [text, setText] = useState(b.reminder_text?.trim() ? b.reminder_text : DEFAULT_REMINDER_TEXT);
  const [backOn, setBackOn] = useState(b.return_enabled === true);
  const [backText, setBackText] = useState(b.return_text?.trim() ? b.return_text : DEFAULT_RETURN_TEXT);
  const [days, setDays] = useState(b.return_days ?? 20);
  const minutes = [...(b.reminder_minutes ?? [120])].sort((x, y) => x - y);
  const options = (current?: number) =>
    current && !REMINDER_OPTIONS.some(([v]) => v === current) ? [...REMINDER_OPTIONS, [current, reminderLabel(current)] as const] : REMINDER_OPTIONS;
  const name = b.name || SAMPLE_VARS.estabelecimento;

  return (
    <section className="card space-y-4">
      <h2 className="font-semibold text-navy">Lembretes pelo WhatsApp</h2>
      <label className="flex items-start gap-3">
        <input type="checkbox" name="reminder_enabled" checked={on} onChange={(e) => setOn(e.target.checked)} className="mt-1 h-4 w-4 accent-coral" />
        <span className="text-sm"><span className="font-semibold">Lembrar o cliente antes do horário</span><br /><span className="text-slate-500">Ajuda a diminuir faltas e atrasos.</span></span>
      </label>
      {on && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="reminder-1">Quando lembrar</label>
              <select id="reminder-1" name="reminder_minutes" defaultValue={minutes[0]} className="input">
                {options(minutes[0]).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="reminder-2">Lembrar mais uma vez (opcional)</label>
              <select id="reminder-2" name="reminder_minutes" defaultValue={minutes[1] ?? ""} className="input">
                <option value="">Não</option>
                {options(minutes[1]).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          </div>
          <MessageEditor id="reminder-text" name="reminder_text" value={text} onChange={setText} defaultText={DEFAULT_REMINDER_TEXT} variables={CONFIRM_VARIABLES} />
          <Preview text={renderReminder(text, { ...SAMPLE_VARS, servico: getSegment(b.business_type).ex.sampleService, estabelecimento: name, endereco: b.address ?? "" })} />
        </>
      )}

      <label className="flex items-start gap-3 border-t border-slate-100 pt-4">
        <input type="checkbox" name="return_enabled" checked={backOn} onChange={(e) => setBackOn(e.target.checked)} className="mt-1 h-4 w-4 accent-coral" />
        <span className="text-sm"><span className="font-semibold">Chamar de volta quem não vem há um tempo</span><br /><span className="text-slate-500">Uma mensagem por visita, só para quem não tem horário marcado.</span></span>
      </label>
      {backOn && (
        <>
          <div className="sm:w-1/2">
            <label className="label" htmlFor="return-days">Depois de quantos dias sem vir</label>
            <select id="return-days" name="return_days" value={days} onChange={(e) => setDays(Number(e.target.value))} className="input">
              {[...new Set([...RETURN_DAY_OPTIONS, days])].sort((x, y) => x - y).map((v) => <option key={v} value={v}>{v} dias</option>)}
            </select>
          </div>
          <MessageEditor id="return-text" name="return_text" value={backText} onChange={setBackText} defaultText={DEFAULT_RETURN_TEXT} variables={RETURN_VARIABLES} rows={6} />
          <Preview text={renderReturn(backText, { nome: SAMPLE_VARS.nome, dias: String(days), estabelecimento: name, link, telefone: SAMPLE_VARS.telefone })} />
        </>
      )}

      {(on || backOn) && (
        <div className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600">
          {auto === "on" ? (
            <p>✅ <b>Envio automático ligado.</b> Os lembretes saem sozinhos pelo WhatsApp do Pontual, com o texto padrão aprovado pelo WhatsApp e os dados do cliente. O texto acima vale para os botões da aba <Link href="/painel/lembretes" className="font-semibold text-coral">Lembretes</Link>.</p>
          ) : (
            <p>O envio automático começa a funcionar em breve. Até lá, a aba <Link href="/painel/lembretes" className="font-semibold text-coral">Lembretes</Link> mostra quem lembrar, e um toque abre o seu WhatsApp com a mensagem pronta.</p>
          )}
        </div>
      )}
    </section>
  );
}
