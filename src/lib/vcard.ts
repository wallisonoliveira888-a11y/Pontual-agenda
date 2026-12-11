import { pickBestPhone } from "./contacts";

export type SavedContact = { n: string; p: string };

function decodeQuotedPrintable(text: string, charset: string): string {
  const bytes: number[] = [];
  const s = text.replace(/=\r?\n/g, "");
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(s.slice(i + 1, i + 3))) {
      bytes.push(parseInt(s.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(s.charCodeAt(i) & 0xff);
    }
  }
  try {
    return new TextDecoder(charset || "utf-8").decode(new Uint8Array(bytes));
  } catch {
    return new TextDecoder("utf-8").decode(new Uint8Array(bytes));
  }
}

function unescapeValue(v: string): string {
  return v.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();
}

/** Lê um arquivo .vcf (um ou vários contatos) e devolve nome + melhor telefone de cada um. */
export function parseVCards(text: string): SavedContact[] {
  // Junta linhas "dobradas" (continuação começa com espaço ou tab)
  const lines = text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const out: SavedContact[] = [];
  let fn = "";
  let nParts = "";
  let org = "";
  let tels: string[] = [];
  let inCard = false;
  let pendingQP: { key: string; charset: string; value: string } | null = null;

  const handle = (rawKey: string, value: string) => {
    const params = rawKey.split(";");
    const prop = params[0].replace(/^item\d+\./i, "").toUpperCase();
    const isQP = params.some((p) => /ENCODING=QUOTED-PRINTABLE|^QUOTED-PRINTABLE$/i.test(p));
    const charset = params.find((p) => /^CHARSET=/i.test(p))?.split("=")[1] ?? "utf-8";
    const val = isQP ? decodeQuotedPrintable(value, charset) : value;
    if (prop === "FN") fn = unescapeValue(val);
    else if (prop === "N") {
      const [last = "", first = "", middle = ""] = val.split(";").map(unescapeValue);
      nParts = [first, middle, last].filter(Boolean).join(" ");
    } else if (prop === "ORG") org = unescapeValue(val.split(";")[0] ?? "");
    else if (prop === "TEL") tels.push(val.replace(/^tel:/i, ""));
  };

  for (const line of lines) {
    // Quoted-printable antigo (Android) continua com "=" no fim da linha
    if (pendingQP) {
      pendingQP.value += "\n" + line;
      if (!line.endsWith("=")) { handle(pendingQP.key, pendingQP.value); pendingQP = null; }
      continue;
    }
    const upper = line.trim().toUpperCase();
    if (upper === "BEGIN:VCARD") { inCard = true; fn = ""; nParts = ""; org = ""; tels = []; continue; }
    if (upper === "END:VCARD") {
      if (inCard) {
        const name = (fn || nParts || org).replace(/\s+/g, " ").trim();
        const phone = pickBestPhone(tels);
        if (name && phone) out.push({ n: name, p: phone });
      }
      inCard = false;
      continue;
    }
    if (!inCard) continue;
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const key = line.slice(0, idx);
    const value = line.slice(idx + 1);
    if (/QUOTED-PRINTABLE/i.test(key) && value.endsWith("=")) { pendingQP = { key, charset: "", value }; continue; }
    handle(key, value);
  }

  // Tira repetidos (mesmo telefone)
  const seen = new Set<string>();
  return out.filter((c) => (seen.has(c.p) ? false : (seen.add(c.p), true)));
}

/** Tira acentos e deixa minúsculo, para buscar "joao" e achar "João". */
export function simplify(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}
