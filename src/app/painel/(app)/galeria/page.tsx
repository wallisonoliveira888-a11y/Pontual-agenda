import type { Metadata } from "next";
import { requireBusiness } from "@/lib/owner";
import { PlanLock } from "@/components/PlanLock";
import type { GalleryPhoto } from "@/lib/types";
import { GALLERY_MAX, galleryUrl } from "@/lib/gallery";
import { UploadForm } from "./UploadForm";
import { DeletePhotoButton } from "./DeletePhotoButton";
import { movePhoto, setGalleryEnabled } from "./actions";

export const metadata: Metadata = { title: "Fotos do link" };

export default async function Page() {
  const { supabase, business, modules } = await requireBusiness();
  if (!modules.has("gallery")) return <PlanLock module="gallery" title="Fotos do link" />;
  if (business.gallery_enabled === undefined) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-bold text-navy">Fotos do link</h1>
        <p className="card text-sm text-slate-600">Falta rodar a atualização do banco de dados (016) no Supabase para liberar as fotos.</p>
      </div>
    );
  }
  const { data } = await supabase.from("gallery_photos").select("*").eq("business_id", business.id)
    .order("sort").order("created_at", { ascending: false }).returns<GalleryPhoto[]>();
  const photos = data ?? [];
  const on = business.gallery_enabled;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-navy">Fotos do link</h1>
        <p className="text-sm text-slate-500">Mostre fotos de antes e depois dos seus trabalhos. Elas aparecem no seu link, logo acima da hora de agendar.</p>
      </div>

      <form action={setGalleryEnabled} className={`card flex flex-wrap items-center justify-between gap-3 ${on ? "border-emerald-200 bg-emerald-50" : ""}`}>
        <input type="hidden" name="on" value={on ? "0" : "1"} />
        <p className="text-sm">
          {on ? <><b className="text-emerald-800">Aparecendo no link</b><br /><span className="text-slate-600">Os clientes veem as fotos ao agendar.</span></>
            : <><b>Escondido do link</b><br /><span className="text-slate-600">Você pode ir colocando as fotos e ligar quando quiser.</span></>}
        </p>
        <button className={on ? "btn-ghost px-4 py-2" : "btn-primary px-4 py-2"}>{on ? "Esconder do link" : "Mostrar no link"}</button>
      </form>

      <UploadForm disabled={photos.length >= GALLERY_MAX} />

      <section className="space-y-3">
        <h2 className="font-semibold text-navy">Seus trabalhos <span className="font-normal text-slate-500">({photos.length} de {GALLERY_MAX})</span></h2>
        {photos.length === 0 ? (
          <p className="card text-center text-sm text-slate-500">Nenhuma foto ainda.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {photos.map((p, i) => (
              <li key={p.id} className="card space-y-2 p-3">
                <div className={`grid gap-1 overflow-hidden rounded-xl ${p.before_path ? "grid-cols-2" : "grid-cols-1"}`}>
                  {p.before_path && <Shot src={galleryUrl(p.before_path)} label="Antes" />}
                  <Shot src={galleryUrl(p.after_path)} label={p.before_path ? "Depois" : null} />
                </div>
                {p.caption && <p className="text-sm text-slate-700">{p.caption}</p>}
                <div className="flex flex-wrap gap-2">
                  <form action={movePhoto}>
                    <input type="hidden" name="id" value={p.id} /><input type="hidden" name="dir" value="up" />
                    <button className="btn-ghost px-3 py-1.5 text-xs" disabled={i === 0} aria-label="Mover para antes">↑</button>
                  </form>
                  <form action={movePhoto}>
                    <input type="hidden" name="id" value={p.id} /><input type="hidden" name="dir" value="down" />
                    <button className="btn-ghost px-3 py-1.5 text-xs" disabled={i === photos.length - 1} aria-label="Mover para depois">↓</button>
                  </form>
                  <DeletePhotoButton id={p.id} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Shot({ src, label }: { src: string; label: string | null }) {
  return (
    <div className="relative aspect-[4/5] bg-slate-100">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={label ?? "Trabalho"} loading="lazy" className="h-full w-full object-cover" />
      {label && <span className="absolute left-1.5 top-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">{label}</span>}
    </div>
  );
}
