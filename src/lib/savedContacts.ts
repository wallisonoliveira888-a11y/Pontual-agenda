// Contatos importados do celular ficam guardados só neste aparelho (no navegador),
// não vão para o servidor. Assim a agenda pessoal do barbeiro não sai do celular dele.
import { simplify, type SavedContact } from "./vcard";

const KEY = "pontual:contatos";
type Entry = SavedContact & { s: string };
let cache: Entry[] | null = null;
const listeners = new Set<() => void>();

function load(): Entry[] {
  if (cache) return cache;
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]") as SavedContact[];
    cache = list.map((c) => ({ ...c, s: simplify(c.n) }));
  } catch {
    cache = [];
  }
  return cache;
}

export function saveContacts(list: SavedContact[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
  cache = null;
  listeners.forEach((l) => l());
}

export function clearContacts() {
  localStorage.removeItem(KEY);
  cache = null;
  listeners.forEach((l) => l());
}

export function subscribeContacts(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function savedContactsCount(): number {
  return typeof window === "undefined" ? 0 : load().length;
}

/** Busca por pedaço do nome (sem acento) ou do telefone. */
export function searchSavedContacts(query: string, limit = 6): SavedContact[] {
  if (typeof window === "undefined") return [];
  const q = simplify(query.trim());
  if (q.length < 2) return [];
  const digits = q.replace(/\D/g, "");
  const byPhone = /^[\d\s().+-]+$/.test(q) && digits.length >= 3;
  const words = q.split(/\s+/).filter(Boolean);
  const out: SavedContact[] = [];
  for (const c of load()) {
    const ok = byPhone ? c.p.includes(digits.length > 11 && digits.startsWith("55") ? digits.slice(2) : digits) : words.every((w) => c.s.includes(w));
    if (ok) out.push({ n: c.n, p: c.p });
    if (out.length >= 50) break;
  }
  // Quem começa com o que foi digitado aparece primeiro
  return out.sort((a, b) => Number(!simplify(b.n).startsWith(q)) - Number(!simplify(a.n).startsWith(q)) || a.n.localeCompare(b.n)).slice(0, limit);
}
