/**
 * Lê uma lista de serviços colada (de planilha, WhatsApp, site, outro app) ou de um arquivo .csv/.txt.
 * Cada linha vira um serviço. Preço e tempo são opcionais e podem vir em qualquer ordem:
 *   "Corte masculino - R$ 35,00 - 30 min"
 *   "Barba 25 40min"
 *   "Progressiva;180;2h"          (CSV com ; ou ,)
 *   "Luzes<TAB>1h30<TAB>R$ 250"   (copiado do Excel/Google Planilhas)
 */

export type ParsedService = {
  name: string;
  price_cents: number | null;
  duration_min: number | null;
};

const MAX_NAME = 60;

// "30 min", "30min", "30 minutos", "30m", "1h", "1 hora", "1h30", "1h 30min", "1:30h", "2 horas e 30 minutos"
const DURATION_RE =
  /(\d{1,2})\s*(?:h|hr|hrs|horas?)\s*(?:e\s*)?(\d{1,2})?\s*(?:min(?:utos?)?|m)?(?![a-zà-ú])|(\d{1,2}):(\d{2})\s*(?:h|hrs?|horas?)?(?![a-zà-ú\d])|(\d{1,3})\s*(?:min(?:utos?)?|m|')(?![a-zà-ú])/i;

function durationFromMatch(m: RegExpMatchArray): number | null {
  let min: number;
  if (m[1] !== undefined) min = Number(m[1]) * 60 + Number(m[2] ?? 0);
  else if (m[3] !== undefined) min = Number(m[3]) * 60 + Number(m[4]);
  else min = Number(m[5]);
  if (!Number.isFinite(min) || min < 5 || min > 600) return null;
  return min;
}

/** "R$ 1.250,00", "35,50", "35.50", "35" -> centavos */
function moneyToCents(raw: string): number | null {
  let s = raw.replace(/r\$|\s/gi, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ""); // 1.250 = mil duzentos e cinquenta
  const v = Number(s);
  if (!Number.isFinite(v) || v < 0 || v > 100000) return null;
  return Math.round(v * 100);
}

const MONEY_WITH_SYMBOL = /r\$\s*(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/i;
const MONEY_DECIMAL = /(?<![\d.,])(\d{1,3}(?:\.\d{3})*,\d{2}|\d+[.,]\d{2})(?![\d.,])/;
const TRAILING_NUMBER = /(?:^|\s|[-–—|:])(\d{1,5})\s*(?:reais)?\s*$/i;

function cleanName(s: string): string {
  return s
    .replace(/\ba\s+partir\s+de\b/gi, " ")
    .replace(/\bvalor\b|\bpreço\b|\btempo\b|\bdura[çc][ãa]o\b/gi, " ")
    .replace(/\.{2,}/g, " ")
    .replace(/[•·*✂️💈✨▪️►]/gu, " ")
    .replace(/^[\s\-–—|:;,.()]+|[\s\-–—|:;,.(]+$/g, "")
    .replace(/\(\s*\)/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, MAX_NAME)
    .trim();
}

function isHeader(line: string): boolean {
  const l = line.toLowerCase();
  return /servi[çc]o|nome|descri[çc][ãa]o/.test(l) && /pre[çc]o|valor|tempo|dura[çc][ãa]o/.test(l) && !/\d/.test(l);
}

function parseCells(cells: string[]): ParsedService | null {
  let name = "";
  let price: number | null = null;
  let duration: number | null = null;
  for (const raw of cells) {
    const cell = raw.trim().replace(/^"|"$/g, "").trim();
    if (!cell) continue;
    const d = cell.match(DURATION_RE);
    if (duration === null && d && d[0].trim().length >= cell.replace(/\s/g, "").length - 1) {
      duration = durationFromMatch(d);
      if (duration !== null) continue;
    }
    if (price === null && /^(r\$)?\s*[\d.,]+\s*(reais)?$/i.test(cell)) {
      const c = moneyToCents(cell.replace(/reais/i, ""));
      if (c !== null) { price = c; continue; }
    }
    if (!name) name = cleanName(cell);
  }
  if (!name || !/[a-zà-ú]/i.test(name)) return null;
  return { name, price_cents: price, duration_min: duration };
}

function parseFreeText(line: string): ParsedService | null {
  let rest = ` ${line} `;
  let duration: number | null = null;
  let price: number | null = null;

  const d = rest.match(DURATION_RE);
  if (d) {
    duration = durationFromMatch(d);
    if (duration !== null) rest = rest.replace(d[0], " ");
  }

  for (const re of [MONEY_WITH_SYMBOL, MONEY_DECIMAL, TRAILING_NUMBER]) {
    const m = rest.match(re);
    if (m) {
      const c = moneyToCents(m[1]);
      if (c !== null) {
        price = c;
        rest = rest.replace(m[0], " ");
        break;
      }
    }
  }

  const name = cleanName(rest);
  if (!name || !/[a-zà-ú]/i.test(name)) return null;
  return { name, price_cents: price, duration_min: duration };
}

export function parseServiceList(text: string): ParsedService[] {
  const out: ParsedService[] = [];
  const seen = new Set<string>();
  for (const rawLine of text.replace(/\r/g, "").split("\n")) {
    const line = rawLine.trim();
    if (!line || isHeader(line)) continue;
    let item: ParsedService | null;
    if (line.includes("\t")) item = parseCells(line.split("\t"));
    else if (line.includes(";")) item = parseCells(line.split(";"));
    else if (/^[^,]+,[^,]*,[^,]*$/.test(line) && !/\d,\d{2}\b/.test(line)) item = parseCells(line.split(","));
    else item = parseFreeText(line);
    if (!item) continue;
    const key = normalizeName(item.name);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export function normalizeName(name: string): string {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}
