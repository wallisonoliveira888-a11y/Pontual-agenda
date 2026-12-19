"use client";

import { useEffect, useState } from "react";

export type GalleryItem = { id: string; before: string | null; after: string; caption: string | null };

/** Fotos de antes e depois no link: faixa que rola para o lado; toque abre a foto grande. */
export function Gallery({ items }: { items: GalleryItem[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const item = open === null ? null : items[open];

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") setOpen((i) => (i === null ? i : Math.min(items.length - 1, i + 1)));
      if (e.key === "ArrowLeft") setOpen((i) => (i === null ? i : Math.max(0, i - 1)));
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, [open, items.length]);

  return (
    <section className="mb-5">
      <h2 className="mb-2 text-sm font-semibold text-navy">Nossos trabalhos</h2>
      <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
        {items.map((p, i) => (
          <li key={p.id} className="w-60 shrink-0 snap-start">
            <button type="button" onClick={() => setOpen(i)} className="block w-full overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm">
              <div className={`grid h-56 gap-0.5 ${p.before ? "grid-cols-2" : "grid-cols-1"}`}>
                {p.before && <Shot src={p.before} label="Antes" />}
                <Shot src={p.after} label={p.before ? "Depois" : null} />
              </div>
              {p.caption && <p className="truncate px-3 py-2 text-xs text-slate-600">{p.caption}</p>}
            </button>
          </li>
        ))}
      </ul>

      {item && (
        <div role="dialog" aria-modal="true" aria-label="Foto do trabalho" className="fixed inset-0 z-50 flex flex-col bg-black/95 p-3" onClick={() => setOpen(null)}>
          <div className="flex items-center justify-between text-white">
            <span className="text-sm">{open! + 1} de {items.length}</span>
            <button type="button" className="rounded-full px-3 py-1 text-2xl leading-none" aria-label="Fechar">×</button>
          </div>
          <div className={`grid min-h-0 flex-1 items-center gap-2 py-3 ${item.before ? "grid-cols-2" : "grid-cols-1"}`}>
            {item.before && <Big src={item.before} label="Antes" />}
            <Big src={item.after} label={item.before ? "Depois" : null} />
          </div>
          {item.caption && <p className="pb-2 text-center text-sm text-white">{item.caption}</p>}
          {items.length > 1 && (
            <div className="flex justify-center gap-3 pb-2" onClick={(e) => e.stopPropagation()}>
              <button type="button" className="rounded-full bg-white/15 px-5 py-2 text-white disabled:opacity-30" disabled={open === 0} onClick={() => setOpen(open! - 1)}>‹ Anterior</button>
              <button type="button" className="rounded-full bg-white/15 px-5 py-2 text-white disabled:opacity-30" disabled={open === items.length - 1} onClick={() => setOpen(open! + 1)}>Próxima ›</button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function Shot({ src, label }: { src: string; label: string | null }) {
  return (
    <div className="relative h-full bg-slate-100">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={label ?? "Trabalho"} loading="lazy" className="h-full w-full object-cover" />
      {label && <span className="absolute left-1.5 top-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">{label}</span>}
    </div>
  );
}

function Big({ src, label }: { src: string; label: string | null }) {
  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-center gap-1.5">
      {label && <span className="text-xs font-semibold uppercase tracking-wide text-white/80">{label}</span>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={label ?? "Trabalho"} className="min-h-0 max-w-full rounded-lg object-contain" />
    </div>
  );
}
