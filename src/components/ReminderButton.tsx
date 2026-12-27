"use client";

import { startTransition, useState } from "react";
import { markReminded } from "@/app/painel/(app)/lembretes/actions";

/** Abre o WhatsApp do dono com o lembrete pronto e marca como lembrado. */
export function ReminderButton({ kind, id, href, done, big }: {
  kind: "appointment" | "return"; id: string; href: string; done: boolean; big?: boolean;
}) {
  const [clicked, setClicked] = useState(false);
  const sent = done || clicked;
  return (
    <a
      href={href} target="_blank" rel="noopener"
      onClick={() => {
        setClicked(true);
        startTransition(() => markReminded(kind, id));
      }}
      className={big
        ? `${sent ? "btn-ghost" : "btn-primary"} shrink-0 px-3 py-2 text-xs`
        : `text-sm hover:underline ${sent ? "text-slate-500" : "text-emerald-700"}`}
    >
      {sent ? "✓ Lembrado" : kind === "return" ? "💬 Chamar" : "⏰ Lembrar"}
    </a>
  );
}
