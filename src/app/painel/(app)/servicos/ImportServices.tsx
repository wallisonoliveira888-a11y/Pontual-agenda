"use client";

import { useState, useTransition } from "react";
import { importServices } from "./actions";
import { formatDuration, moneyInputValue, parseMoney } from "@/lib/format";
import { normalizeName, parseServiceList } from "@/lib/serviceImport";

const DURATIONS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 75, 90, 105, 120, 150, 180, 240];

type Row = { key: number; on: boolean; name: string; duration: number | null; price: string };

const EXAMPLE = `Corte - R$ 35,00 - 30 min
Barba 25 30min
Corte + barba 55 45min
Sobrancelha 15`;

export function ImportServices({ existingNames, startOpen = false }: { existingNames: string[]; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [defaultDuration, setDefaultDuration] = useState(30);
  const [deactivateOthers, setDeactivateOthers] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const existing = new Set(existingNames.map(normalizeName));

  function read(source: string) {
    setError("");
    setMsg("");
    const list = parseServiceList(source);
    if (list.length === 0) {
      setError("Não encontrei serviços nesse texto. Coloque um serviço por linha, ex.: “Corte 35 30min”.");
      return;
    }
    setRows(list.map((s, i) => ({
      key: i, on: true, name: s.name, duration: s.duration_min, price: moneyInputValue(s.price_cents),
    })));
  }

  async function readFile(file: File | undefined) {
    if (!file) return;
    if (/\.(xlsx?|ods|numbers)$/i.test(file.name)) {
      setError("Esse arquivo é de planilha. Abra a planilha, selecione as colunas (nome, preço, tempo), copie e cole na caixa acima. Ou salve como CSV.");
      return;
    }
    const buf = await file.arrayBuffer();
    let content = new TextDecoder("utf-8").decode(buf);
    if (content.includes("\uFFFD")) content = new TextDecoder("windows-1252").decode(buf); // CSV salvo pelo Excel
    setText(content);
    read(content);
  }

  function update(key: number, patch: Partial<Row>) {
    setRows((r) => r?.map((x) => (x.key === key ? { ...x, ...patch } : x)) ?? null);
  }

  function save() {
    if (!rows) return;
    const chosen = rows.filter((r) => r.on && r.name.trim());
    for (const r of chosen) {
      const p = parseMoney(r.price);
      if (Number.isNaN(p)) { setError(`Preço inválido em “${r.name}”. Use só números, ex.: 35 ou 35,50.`); return; }
    }
    if (chosen.length === 0) { setError("Marque pelo menos um serviço."); return; }
    setError("");
    startTransition(async () => {
      const res = await importServices(
        chosen.map((r) => ({ name: r.name.trim(), duration_min: r.duration ?? defaultDuration, price_cents: parseMoney(r.price) })),
        { deactivateOthers },
      );
      if (res.error) { setError(res.error); return; }
      const parts = [];
      if (res.created) parts.push(`${res.created} novo(s)`);
      if (res.updated) parts.push(`${res.updated} atualizado(s)`);
      if (res.deactivated) parts.push(`${res.deactivated} desativado(s)`);
      setMsg(`Pronto! Serviços importados: ${parts.join(", ")}. Confira a lista abaixo.`);
      setRows(null);
      setText("");
      setOpen(false);
    });
  }

  const chosenCount = rows?.filter((r) => r.on).length ?? 0;
  const noDuration = rows?.filter((r) => r.on && r.duration === null).length ?? 0;

  return (
    <section className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold text-navy">📋 Importar lista de serviços</h2>
          <p className="text-sm text-slate-500">
            Já tem sua tabela de preços em outro app, planilha ou no WhatsApp? Copie e cole aqui, sem digitar um por um.
          </p>
        </div>
        {!open && <button type="button" onClick={() => setOpen(true)} className="btn-dark">Importar lista</button>}
      </div>

      {open && !rows && (
        <div className="space-y-3">
          <div>
            <label className="label">Cole a lista (um serviço por linha; preço e tempo são opcionais)</label>
            <textarea
              value={text} onChange={(e) => setText(e.target.value)} rows={7}
              className="input font-mono text-sm" placeholder={EXAMPLE}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => read(text)} disabled={!text.trim()} className="btn-dark">Ler lista</button>
            <label className="btn-ghost cursor-pointer">
              Escolher arquivo (.csv ou .txt)
              <input type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only"
                onChange={(e) => { readFile(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            <button type="button" onClick={() => { setOpen(false); setError(""); }} className="btn-ghost">Cancelar</button>
          </div>
          <p className="text-xs text-slate-500">
            Dá para copiar direto do Excel ou Google Planilhas (colunas de nome, preço e tempo, em qualquer ordem), da
            mensagem de preços do WhatsApp ou da tela de serviços de outro app. Você confere tudo antes de salvar.
          </p>
        </div>
      )}

      {open && rows && (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            Encontrei <b>{rows.length}</b> serviço(s). Confira, corrija o que precisar e desmarque o que não quiser.
          </p>
          <ul className="space-y-2">
            {rows.map((r) => {
              const dup = existing.has(normalizeName(r.name));
              return (
                <li key={r.key} className={`rounded-xl border p-2 ${r.on ? "border-slate-200" : "border-slate-100 opacity-50"}`}>
                  <div className="grid grid-cols-[auto_1fr_1fr] gap-2 sm:grid-cols-[auto_2fr_1fr_1fr] sm:items-center">
                    <input type="checkbox" checked={r.on} onChange={(e) => update(r.key, { on: e.target.checked })}
                      className="mt-3 h-5 w-5 accent-coral sm:mt-0" aria-label="Importar este serviço" />
                    <input value={r.name} maxLength={60} onChange={(e) => update(r.key, { name: e.target.value })} className="input col-span-2 sm:col-span-1" aria-label="Serviço" />
                    <select
                      value={r.duration ?? ""} aria-label="Tempo" className="input col-start-2 sm:col-start-auto"
                      onChange={(e) => update(r.key, { duration: e.target.value ? Number(e.target.value) : null })}
                    >
                      <option value="">Padrão</option>
                      {(r.duration && !DURATIONS.includes(r.duration) ? [...DURATIONS, r.duration].sort((a, b) => a - b) : DURATIONS)
                        .map((d) => <option key={d} value={d}>{formatDuration(d)}</option>)}
                    </select>
                    <input value={r.price} inputMode="decimal" placeholder="Preço (R$)" aria-label="Preço"
                      onChange={(e) => update(r.key, { price: e.target.value })} className="input" />
                  </div>
                  {dup && r.on && <p className="mt-1 pl-7 text-xs text-amber-700">Já existe: o tempo e o preço serão atualizados.</p>}
                </li>
              );
            })}
          </ul>

          <div className="space-y-2 rounded-xl bg-paper p-3 text-sm">
            {noDuration > 0 && (
              <label className="flex flex-wrap items-center gap-2">
                <span>{noDuration} serviço(s) sem tempo. Usar</span>
                <select value={defaultDuration} onChange={(e) => setDefaultDuration(Number(e.target.value))} className="input w-auto py-1.5">
                  {DURATIONS.map((d) => <option key={d} value={d}>{formatDuration(d)}</option>)}
                </select>
                <span>(dá para mudar cada um depois)</span>
              </label>
            )}
            {existingNames.length > 0 && (
              <label className="flex items-start gap-2">
                <input type="checkbox" checked={deactivateOthers} onChange={(e) => setDeactivateOthers(e.target.checked)} className="mt-0.5 h-4 w-4 accent-coral" />
                <span>Desativar os serviços que já estão cadastrados e não estão nesta lista (ex.: os serviços de exemplo). Eles não são apagados.</span>
              </label>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={save} disabled={pending || chosenCount === 0} className="btn-primary">
              {pending ? "Importando..." : `Importar ${chosenCount} serviço(s)`}
            </button>
            <button type="button" onClick={() => { setRows(null); setError(""); }} className="btn-ghost">Voltar e editar o texto</button>
          </div>
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
      {msg && <p className="text-sm font-medium text-emerald-700">{msg}</p>}
    </section>
  );
}
