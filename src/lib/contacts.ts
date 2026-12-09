/** Deixa o telefone de um contato do celular no formato que o app usa: DDD + número, só dígitos. */
export function normalizeContactPhone(raw: string): string {
  let d = raw.replace(/\D/g, "");
  if (raw.trim().startsWith("+") || d.length > 11) {
    if (d.startsWith("55") && d.length >= 12) d = d.slice(2); // +55 do Brasil
  }
  if (d.startsWith("0") && d.length >= 11) d = d.replace(/^0+/, ""); // 0 + DDD (ex.: 041...)
  // Operadora no começo (ex.: 0 15 41 99999-9999) -> fica com os 11 últimos
  if (d.length > 11) d = d.slice(-11);
  return d;
}

/** Escolhe o melhor número da lista: de preferência celular (11 dígitos começando com 9 após o DDD). */
export function pickBestPhone(phones: string[] | undefined): string {
  const list = (phones ?? []).map(normalizeContactPhone).filter((p) => p.length >= 8);
  return list.find((p) => p.length === 11 && p[2] === "9") ?? list.find((p) => p.length >= 10) ?? list[0] ?? "";
}

type ContactsManager = {
  select: (props: string[], opts?: { multiple?: boolean }) => Promise<{ name?: string[]; tel?: string[] }[]>;
};

/** Lista de contatos do celular (só existe no Chrome do Android, por enquanto). */
export function getContactsManager(): ContactsManager | null {
  if (typeof window === "undefined") return null;
  const nav = navigator as Navigator & { contacts?: ContactsManager };
  return "ContactsManager" in window && nav.contacts ? nav.contacts : null;
}

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
