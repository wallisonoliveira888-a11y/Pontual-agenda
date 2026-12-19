"use client";

import { useActionState, useState } from "react";
import { addPhoto, type GalleryState } from "./actions";
import { GALLERY_MAX_SIDE } from "@/lib/gallery";

/** Reduz a foto no próprio aparelho (lado maior 1600 px, JPEG) para enviar rápido e abrir leve no link. */
async function shrink(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, GALLERY_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.82));
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file; // o servidor confere o formato
  }
}

function Picker({ name, label, hint, preview, onPick }: { name: string; label: string; hint: string; preview: string | null; onPick: (url: string | null) => void }) {
  return (
    <label className="block cursor-pointer">
      <span className="label">{label}</span>
      <span className="relative flex aspect-[4/5] items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-center text-sm text-slate-500 hover:border-coral">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="px-3">📷<br />{hint}</span>
        )}
      </span>
      <input
        type="file" name={name} accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="sr-only"
        onChange={(e) => { const f = e.target.files?.[0]; onPick(f ? URL.createObjectURL(f) : null); }}
      />
    </label>
  );
}

export function UploadForm({ disabled }: { disabled?: boolean }) {
  const [before, setBefore] = useState<string | null>(null);
  const [after, setAfter] = useState<string | null>(null);
  const [state, action, pending] = useActionState(async (prev: GalleryState, fd: FormData) => {
    for (const key of ["before", "after"]) {
      const f = fd.get(key);
      if (f instanceof File && f.size > 0) fd.set(key, await shrink(f));
    }
    const result = await addPhoto(prev, fd);
    // Deu certo: limpa as fotos escolhidas (o formulário se limpa sozinho depois do envio)
    if (result?.ok) { setBefore(null); setAfter(null); }
    return result;
  }, undefined);

  return (
    <form action={action} className="card space-y-4">
      <h2 className="font-semibold text-navy">Novo trabalho</h2>
      <div className="grid grid-cols-2 gap-3">
        <Picker name="before" label="Antes (opcional)" hint="Toque para escolher a foto de antes" preview={before} onPick={setBefore} />
        <Picker name="after" label="Depois" hint="Toque para escolher a foto do resultado" preview={after} onPick={setAfter} />
      </div>
      <div>
        <label className="label">Legenda (opcional)</label>
        <input name="caption" maxLength={120} className="input" placeholder="Ex.: Degradê com barba" />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-primary px-6" disabled={pending || disabled || !after}>{pending ? "Enviando..." : "Adicionar ao link"}</button>
        {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
        {state?.ok && !state.error && <span className="text-sm text-emerald-700">Foto adicionada ✓</span>}
      </div>
      <p className="hint">Só coloque fotos de clientes que autorizaram aparecer. As fotos ficam visíveis para qualquer pessoa que abrir o seu link.</p>
    </form>
  );
}
