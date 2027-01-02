"use client";

import { useRef } from "react";
import { CONFIRM_TEXT_MAX } from "@/lib/messages";

/** Caixa de texto da mensagem com botões para inserir {nome}, {hora}... */
export function MessageEditor({ id, name, value, onChange, defaultText, variables, rows = 8 }: {
  id: string; name: string; value: string; onChange: (text: string) => void;
  defaultText: string; variables: readonly (readonly [string, string])[]; rows?: number;
}) {
  const box = useRef<HTMLTextAreaElement>(null);

  function insert(key: string) {
    const el = box.current;
    const tag = `{${key}}`;
    if (!el) return onChange(value + tag);
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    onChange((value.slice(0, start) + tag + value.slice(end)).slice(0, CONFIRM_TEXT_MAX));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(start + tag.length, start + tag.length); });
  }

  return (
    <div>
      <label className="label" htmlFor={id}>Mensagem</label>
      <textarea
        id={id} ref={box} name={name} rows={rows} maxLength={CONFIRM_TEXT_MAX}
        value={value} onChange={(e) => onChange(e.target.value)} className="input font-normal"
      />
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="hint mr-1">Inserir:</span>
        {variables.map(([key, label]) => (
          <button key={key} type="button" onClick={() => insert(key)} title={label}
            className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs hover:border-navy">
            {label}
          </button>
        ))}
        {value !== defaultText && (
          <button type="button" onClick={() => onChange(defaultText)} className="ml-auto text-xs font-medium text-coral underline">
            Voltar ao texto padrão
          </button>
        )}
      </div>
      <p className="hint mt-1">As palavras entre chaves, como {"{nome}"}, viram os dados de cada cliente.</p>
    </div>
  );
}
