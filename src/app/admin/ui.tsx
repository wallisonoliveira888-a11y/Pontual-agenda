import type { AccessState } from "@/lib/subscription";

export const STATE_LABEL: Record<AccessState, { text: string; cls: string }> = {
  active: { text: "Pago / liberado", cls: "bg-emerald-100 text-emerald-800" },
  trial: { text: "Teste grátis", cls: "bg-sky-100 text-sky-800" },
  grace: { text: "Venceu (tolerância)", cls: "bg-amber-100 text-amber-900" },
  blocked: { text: "Bloqueado", cls: "bg-red-100 text-red-700" },
  courtesy: { text: "Cortesia", cls: "bg-violet-100 text-violet-800" },
};

export function StateBadge({ state }: { state: AccessState }) {
  const s = STATE_LABEL[state];
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${s.cls}`}>{s.text}</span>;
}

export function fmtDate(d: Date | string | null | undefined, withTime = false): string {
  if (!d) return "—";
  return new Date(d).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

/** Mostra o erro real na tela (só o admin vê), para dar para saber o que falta configurar. */
export function LoadError({ message }: { message: string }) {
  return (
    <div className="card space-y-2 text-sm">
      <h1 className="text-lg font-bold text-navy">Não deu para carregar o painel</h1>
      <p className="text-slate-600">Mande um print desta tela para o suporte. Detalhe do erro:</p>
      <pre className="whitespace-pre-wrap rounded-xl bg-slate-100 p-3 text-xs text-red-700">{message}</pre>
    </div>
  );
}
