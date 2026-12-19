// Fotos de antes e depois que o dono mostra no link de agendamento.

/** Pasta (bucket) do Supabase Storage onde as fotos ficam. */
export const GALLERY_BUCKET = "galeria";
/** Quantos trabalhos cada estabelecimento pode mostrar. */
export const GALLERY_MAX = 40;
/** Lado maior da foto depois de reduzida no aparelho (deixa leve para o cliente abrir no celular). */
export const GALLERY_MAX_SIDE = 1600;

/** Endereço público da foto (o bucket é público só para leitura). */
export function galleryUrl(path: string): string {
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
  return `${base}/storage/v1/object/public/${GALLERY_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
}
