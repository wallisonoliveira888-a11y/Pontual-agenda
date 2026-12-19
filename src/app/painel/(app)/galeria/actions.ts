"use server";

import { revalidatePath } from "next/cache";
import { requireBusiness } from "@/lib/owner";
import { GALLERY_BUCKET, GALLERY_MAX } from "@/lib/gallery";

export type GalleryState = { error?: string; ok?: number } | undefined;

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_BYTES = 5 * 1024 * 1024;

function pickFile(v: FormDataEntryValue | null): File | null {
  return v instanceof File && v.size > 0 ? v : null;
}

export async function addPhoto(_: GalleryState, formData: FormData): Promise<GalleryState> {
  const { supabase, business, modules } = await requireBusiness();
  if (!modules.has("gallery")) return { error: "Seu plano não inclui as fotos no link." };
  if (business.gallery_enabled === undefined) return { error: "Falta rodar a atualização do banco (016) no Supabase." };

  const after = pickFile(formData.get("after"));
  const before = pickFile(formData.get("before"));
  if (!after) return { error: "Escolha a foto do resultado (depois)." };
  for (const f of [after, before]) {
    if (!f) continue;
    if (!TYPES[f.type]) return { error: "Use foto em JPG, PNG ou WEBP." };
    if (f.size > MAX_BYTES) return { error: "A foto passou de 5 MB. Escolha uma menor." };
  }
  const { count } = await supabase.from("gallery_photos").select("id", { count: "exact", head: true }).eq("business_id", business.id);
  if ((count ?? 0) >= GALLERY_MAX) return { error: `Limite de ${GALLERY_MAX} trabalhos. Apague algum para colocar outro.` };

  const id = crypto.randomUUID();
  const storage = supabase.storage.from(GALLERY_BUCKET);
  const uploaded: string[] = [];
  async function send(file: File, kind: "antes" | "depois") {
    const path = `${business.id}/${id}-${kind}.${TYPES[file.type]}`;
    const { error } = await storage.upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
    if (error) throw error;
    uploaded.push(path);
    return path;
  }
  try {
    const afterPath = await send(after, "depois");
    const beforePath = before ? await send(before, "antes") : null;
    const caption = String(formData.get("caption") ?? "").trim().slice(0, 120) || null;
    const { error } = await supabase.from("gallery_photos").insert({
      id, business_id: business.id, after_path: afterPath, before_path: beforePath, caption, sort: -Math.floor(Date.now() / 1000),
    });
    if (error) throw error;
  } catch {
    if (uploaded.length) await storage.remove(uploaded);
    return { error: "Não foi possível enviar a foto. Tente de novo." };
  }
  revalidatePath("/painel/galeria");
  revalidatePath(`/${business.slug}`);
  return { ok: Date.now() };
}

export async function deletePhoto(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  const id = String(formData.get("id"));
  const { data } = await supabase.from("gallery_photos").select("before_path, after_path")
    .eq("id", id).eq("business_id", business.id).maybeSingle<{ before_path: string | null; after_path: string }>();
  if (!data) return;
  await supabase.from("gallery_photos").delete().eq("id", id).eq("business_id", business.id);
  await supabase.storage.from(GALLERY_BUCKET).remove([data.after_path, data.before_path].filter((p): p is string => Boolean(p)));
  revalidatePath("/painel/galeria");
  revalidatePath(`/${business.slug}`);
}

/** Sobe ou desce um trabalho na ordem do link. */
export async function movePhoto(formData: FormData) {
  const { supabase, business } = await requireBusiness();
  const id = String(formData.get("id"));
  const dir = formData.get("dir") === "up" ? -1 : 1;
  const { data } = await supabase.from("gallery_photos").select("id, sort").eq("business_id", business.id)
    .order("sort").order("created_at", { ascending: false }).returns<{ id: string; sort: number }[]>();
  const list = data ?? [];
  const i = list.findIndex((p) => p.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  // Renumera tudo (0, 1, 2...) para a ordem ficar certinha
  await Promise.all(list.map((p, k) => (p.sort === k ? null : supabase.from("gallery_photos").update({ sort: k }).eq("id", p.id).eq("business_id", business.id))));
  revalidatePath("/painel/galeria");
  revalidatePath(`/${business.slug}`);
}

/** Liga/desliga as fotos no link direto desta tela. */
export async function setGalleryEnabled(formData: FormData) {
  const { supabase, business, modules } = await requireBusiness();
  if (!modules.has("gallery") || business.gallery_enabled === undefined) return;
  await supabase.from("businesses").update({ gallery_enabled: formData.get("on") === "1" }).eq("id", business.id);
  revalidatePath("/painel", "layout");
  revalidatePath(`/${business.slug}`);
}
