// Termos de Uso e Política de Privacidade do Pontual.
// Ao mudar algo importante nos textos, troque TERMS_VERSION: todo dono
// precisará aceitar de novo ao abrir o painel.
export const TERMS_VERSION = "2026-12-11";
export const TERMS_UPDATED_LABEL = "11 de dezembro de 2026";
export const PRIVACY_UPDATED_LABEL = "30 de dezembro de 2026";

// Contato para dúvidas e pedidos sobre dados pessoais (LGPD).
// Configure na Vercel: NEXT_PUBLIC_CONTACT_EMAIL e/ou NEXT_PUBLIC_CONTACT_WHATSAPP.
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "contatopontualagenda@gmail.com";
export const CONTACT_WHATSAPP = (process.env.NEXT_PUBLIC_CONTACT_WHATSAPP ?? "").replace(/\D/g, "");

/** Dono já aceitou a versão atual dos termos? */
export function acceptedCurrentTerms(meta: Record<string, unknown> | undefined) {
  return meta?.terms_version === TERMS_VERSION;
}

export function termsMetadata() {
  return { terms_version: TERMS_VERSION, terms_accepted_at: new Date().toISOString() };
}
