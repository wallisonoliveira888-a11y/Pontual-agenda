"use client";

import { useActionState, useState } from "react";
import { sendReview } from "./actions";

const LABELS = ["", "Muito ruim", "Ruim", "Ok", "Bom", "Excelente!"];

export function ReviewForm({ token, initialRating, initialComment, businessName }: {
  token: string; initialRating: number | null; initialComment: string | null; businessName: string;
}) {
  const [state, action, pending] = useActionState(sendReview, undefined);
  const [rating, setRating] = useState(initialRating ?? 0);

  if (state?.done) {
    return (
      <div className="card space-y-4 text-center">
        <p className="text-4xl">🙏</p>
        <h2 className="text-xl font-bold text-navy">Obrigado pela avaliação!</h2>
        {state.done.rating === 5 && state.done.googleUrl ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">Que bom que você gostou! Pode deixar essa nota também no Google? Ajuda muito a {businessName}.</p>
            <a href={state.done.googleUrl} target="_blank" rel="noopener" className="btn-primary w-full">Avaliar no Google</a>
          </div>
        ) : (
          <p className="text-sm text-slate-600">Sua opinião ajuda a {businessName} a melhorar.</p>
        )}
      </div>
    );
  }

  return (
    <form action={action} className="card space-y-4 text-center">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="rating" value={rating || ""} />
      <p className="font-semibold text-navy">Toque nas estrelas</p>
      <div className="flex justify-center gap-1" role="radiogroup" aria-label="Nota">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} estrela${n > 1 ? "s" : ""}`}
            onClick={() => setRating(n)}
            className={`text-5xl leading-none transition ${n <= rating ? "text-amber-400" : "text-slate-300"}`}
          >
            ★
          </button>
        ))}
      </div>
      <p className="h-5 text-sm text-slate-500">{LABELS[rating]}</p>
      <textarea
        name="comment" rows={3} maxLength={500} defaultValue={initialComment ?? ""} className="input text-left"
        placeholder={rating && rating <= 3 ? "O que podemos melhorar? (opcional)" : "Quer deixar um comentário? (opcional)"}
      />
      <button className="btn-primary w-full" disabled={pending || !rating}>{pending ? "Enviando..." : "Enviar avaliação"}</button>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
