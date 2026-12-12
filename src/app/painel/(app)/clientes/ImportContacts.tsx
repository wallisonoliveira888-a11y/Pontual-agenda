"use client";

import { useState, useSyncExternalStore } from "react";
import { getContactsManager, isIOS } from "@/lib/contacts";
import { parseVCards } from "@/lib/vcard";
import { clearContacts, saveContacts, savedContactsCount, subscribeContacts } from "@/lib/savedContacts";

const noSubscribe = () => () => {};
const ACCEPT = ".vcf,text/vcard,text/x-vcard";

/** Importar a lista de contatos do celular (arquivo .vcf). Fica guardada só neste aparelho. */
export function ImportContacts() {
  const savedCount = useSyncExternalStore(subscribeContacts, savedContactsCount, () => 0);
  const ios = useSyncExternalStore(noSubscribe, isIOS, () => false);
  const android = useSyncExternalStore(noSubscribe, () => getContactsManager() !== null, () => false);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");

  async function importFile(file: File | undefined) {
    if (!file) return;
    setMsg("");
    try {
      const list = parseVCards(await file.text());
      if (list.length === 0) {
        setMsg("Não achei contatos com telefone nesse arquivo. Confira se é o arquivo .vcf exportado dos Contatos.");
        return;
      }
      saveContacts(list);
      setOpen(false);
      setMsg(`Pronto! ${list.length} contatos importados. Agora, no Novo horário, é só digitar o nome.`);
    } catch {
      setMsg("Não consegui ler esse arquivo. Tente exportar de novo.");
    }
  }

  const fileButton = (label: string) => (
    <label className="inline-block cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:border-navy">
      {label}
      <input type="file" accept={ACCEPT} className="sr-only" onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ""; }} />
    </label>
  );

  return (
    <section id="importar" className="card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold text-navy">📇 Lista de contatos do celular</h2>
          <p className="text-sm text-slate-500">
            {savedCount > 0
              ? `${savedCount} contatos importados neste aparelho. Eles aparecem no Novo horário enquanto você digita o nome.`
              : "Importe seus contatos uma vez e eles aparecem no Novo horário enquanto você digita o nome."}
          </p>
        </div>
        {savedCount === 0 && !open && (
          <button type="button" onClick={() => setOpen(true)} className="btn-dark">Importar lista de contatos</button>
        )}
      </div>

      {savedCount > 0 && !open && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setOpen(true)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:border-navy">Atualizar contatos</button>
          <button type="button" onClick={() => { clearContacts(); setMsg("Contatos removidos deste aparelho."); }} className="rounded-lg px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50">Remover</button>
        </div>
      )}

      {open && (
        <div className="space-y-3 rounded-lg bg-paper p-3 text-sm text-slate-700">
          {ios || !android ? (
            <>
              <p className="font-semibold">No iPhone:</p>
              <ol className="list-decimal space-y-1 pl-5">
                <li>Abra o app <b>Contatos</b> e toque em <b>Listas</b> (no canto de cima, à esquerda).</li>
                <li>Segure o dedo em <b>Todos os Contatos</b> e toque em <b>Exportar</b>, depois em <b>OK</b>.</li>
                <li>Escolha <b>Salvar em Arquivos</b> e toque em <b>Salvar</b>.</li>
                <li>Volte aqui, toque em <b>Escolher arquivo de contatos</b> e escolha o arquivo que você salvou.</li>
              </ol>
              {!ios && (
                <p className="text-slate-500">
                  No Android ou no computador: no app Contatos do Google, use <b>Exportar</b> › <b>vCard (.vcf)</b> e escolha o arquivo aqui.
                </p>
              )}
            </>
          ) : (
            <>
              <p>
                No Android você nem precisa importar: no <b>Novo horário</b> já tem o botão <b>Escolher dos contatos</b>.
                Se preferir ver todos enquanto digita, use a opção <b>Exportar</b> do app <b>Contatos</b> (gera um arquivo .vcf) e escolha o arquivo aqui.
              </p>
            </>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {fileButton("Escolher arquivo de contatos")}
            <button type="button" onClick={() => setOpen(false)} className="btn-ghost">Cancelar</button>
          </div>
          <p className="text-xs text-slate-500">
            Os contatos ficam guardados só neste aparelho, não vão para o sistema. Só vira cliente quem você agendar.
            Se salvar contatos novos no celular, é só importar de novo.
          </p>
        </div>
      )}

      {msg && <p className="text-sm font-medium text-navy">{msg}</p>}
    </section>
  );
}
