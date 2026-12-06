"use client";

import { useState } from "react";

export function ShareLink({ link, businessName }: { link: string; businessName: string }) {
  const [copied, setCopied] = useState(false);
  const text = `Agende seu horário na ${businessName} pelo link: ${link}`;
  return (
    <section className="card space-y-3 border-coral/30">
      <h2 className="font-semibold text-navy">Seu link de agendamento</h2>
      <p className="break-all rounded-xl bg-paper px-3 py-2 font-mono text-sm">{link}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button" className="btn-dark"
          onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
        >
          {copied ? "Copiado ✓" : "Copiar link"}
        </button>
        <a className="btn-ghost" target="_blank" href={`https://wa.me/?text=${encodeURIComponent(text)}`}>Enviar no WhatsApp</a>
        <a className="btn-ghost" target="_blank" href={link}>Abrir</a>
      </div>
      <p className="hint">Coloque esse link na bio do Instagram, no Google e no status do WhatsApp.</p>
    </section>
  );
}
