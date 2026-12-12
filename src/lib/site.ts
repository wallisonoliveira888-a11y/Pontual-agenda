import "server-only";
import { headers } from "next/headers";

/** Endereço do site (ex.: https://www.pontualagenda.com.br), sem barra no fim. */
export async function siteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  return `https://${h.get("x-forwarded-host") ?? h.get("host")}`;
}
