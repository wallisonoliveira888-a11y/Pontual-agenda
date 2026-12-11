"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { createOwnerAppointment, ownerSlots, searchCustomers, type Booked, type CustomerHit } from "./actions";
import { getContactsManager, isIOS, normalizeContactPhone, pickBestPhone } from "@/lib/contacts";
import { parseVCards, type SavedContact } from "@/lib/vcard";
import { clearContacts, saveContacts, savedContactsCount, searchSavedContacts, subscribeContacts } from "@/lib/savedContacts";
import type { Combo, Service } from "@/lib/types";
import { summarize } from "@/lib/slots";
import { formatDuration, formatMoney, formatPhone, whatsappLink } from "@/lib/format";

const noSubscribe = () => () => {};

/** Número que veio do preenchimento automático (ex.: "+55 41 99999-8888") vira "(41) 99999-8888". */
function cleanTypedPhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (!value.trim().startsWith("+") && digits.length <= 11) return value;
  const n = normalizeContactPhone(value);
  return formatPhone(n) || n;
}

export function NewAppointmentForm(props: {
  services: Service[];
  combos: Combo[];
  professionals: { id: string; name: string }[];
  initialDate: string;
  initialName?: string;
  initialPhone?: string;
}) {
  const [state, action, pending] = useActionState(createOwnerAppointment, undefined);
  const [selected, setSelected] = useState<string[]>([]);
  const [professionalId, setProfessionalId] = useState(props.professionals[0]?.id ?? "");
  const [date, setDate] = useState(props.initialDate);
  const [time, setTime] = useState("");
  const [client, setClient] = useState({ name: props.initialName ?? "", phone: props.initialPhone ?? "", notes: "" });
  const [slots, setSlots] = useState<string[] | null>(null);
  const [loading, startLoading] = useTransition();
  // Busca nos clientes já atendidos + lista de contatos do celular
  const [hits, setHits] = useState<CustomerHit[]>([]);
  const hasPicker = useSyncExternalStore(noSubscribe, () => getContactsManager() !== null, () => false);
  const ios = useSyncExternalStore(noSubscribe, isIOS, () => false);
  const [pickError, setPickError] = useState("");
  const [local, setLocal] = useState<SavedContact[]>([]);
  const savedCount = useSyncExternalStore(subscribeContacts, savedContactsCount, () => 0);
  const [importMsg, setImportMsg] = useState("");
  const [showHelp, setShowHelp] = useState(false);
  const searchSeq = useRef(0);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function searchTerm(text: string) {
    const q = text.trim();
    const seq = ++searchSeq.current;
    clearTimeout(searchTimer.current);
    setLocal(q.length < 2 ? [] : searchSavedContacts(q));
    if (q.length < 2) { setHits([]); return; }
    searchTimer.current = setTimeout(async () => {
      const found = await searchCustomers(q);
      if (seq === searchSeq.current) setHits(found);
    }, 250);
  }

  function chooseClient(name: string, phone: string) {
    setClient((c) => ({ ...c, name, phone: formatPhone(phone) || phone }));
    searchTerm("");
  }

  async function pickFromContacts() {
    setPickError("");
    const contacts = getContactsManager();
    if (!contacts) return;
    try {
      const [picked] = await contacts.select(["name", "tel"], { multiple: false });
      if (!picked) return; // fechou sem escolher
      const name = (picked.name ?? []).find((n) => n.trim())?.trim() ?? "";
      const phone = pickBestPhone(picked.tel);
      chooseClient(name || client.name, phone);
      if (!phone) setPickError("Esse contato não tem telefone salvo. Digite o WhatsApp, se quiser.");
    } catch {
      setPickError("Não deu para abrir os contatos. Verifique se o navegador tem permissão.");
    }
  }

  async function importFile(file: File | undefined) {
    if (!file) return;
    setImportMsg("");
    try {
      const list = parseVCards(await file.text());
      if (list.length === 0) {
        setImportMsg("Não achei contatos com telefone nesse arquivo. Confira se é o arquivo .vcf exportado dos Contatos.");
        return;
      }
      saveContacts(list);
      setShowHelp(false);
      setImportMsg(`Pronto! ${list.length} contatos importados. Agora é só digitar o nome.`);
    } catch {
      setImportMsg("Não consegui ler esse arquivo. Tente exportar de novo.");
    }
  }

  // Contatos do celular que ainda não são clientes (sem repetir o mesmo telefone)
  const knownPhones = new Set(hits.map((h) => h.phone));
  const localHits = local.filter((c) => !knownPhones.has(c.p));

  const chosen = props.services.filter((s) => selected.includes(s.id));
  const summary = chosen.length ? summarize(chosen, props.combos) : null;

  useEffect(() => {
    if (!selected.length || !professionalId || !date) return;
    startLoading(async () => {
      setSlots(await ownerSlots(date, selected, professionalId));
    });
  }, [selected, professionalId, date]);

  if (state?.booked) return <BookedCard booked={state.booked} />;

  return (
    <form action={action} className="space-y-4">
      <section className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-navy">Cliente</h2>
          {hasPicker && (
            <button type="button" onClick={pickFromContacts} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:border-navy">
              📇 Escolher dos contatos
            </button>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="cliente-nome">Nome</label>
            <input
              id="cliente-nome" name="name" required className="input" autoComplete="name"
              placeholder="Digite para buscar ou cadastrar"
              value={client.name}
              onChange={(e) => { const name = e.target.value; setClient((c) => ({ ...c, name })); searchTerm(name); }}
            />
          </div>
          <div>
            <label className="label" htmlFor="cliente-tel">WhatsApp / telefone (opcional)</label>
            <input
              id="cliente-tel" name="phone" type="tel" inputMode="tel" className="input" autoComplete="tel" placeholder="(41) 99999-9999"
              value={client.phone}
              onChange={(e) => { const phone = cleanTypedPhone(e.target.value); setClient((c) => ({ ...c, phone })); searchTerm(phone); }}
            />
          </div>
        </div>
        {hits.length > 0 && (
          <div>
            <p className="label">Clientes já atendidos</p>
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {hits.map((h) => (
                <li key={h.id}>
                  <button type="button" onClick={() => chooseClient(h.name, h.phone)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-paper">
                    <span className="truncate font-medium">{h.name}</span>
                    <span className="shrink-0 text-xs text-slate-500">{formatPhone(h.phone) || "sem telefone"}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {localHits.length > 0 && (
          <div>
            <p className="label">Seus contatos</p>
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {localHits.map((c) => (
                <li key={c.p}>
                  <button type="button" onClick={() => chooseClient(c.n, c.p)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-paper">
                    <span className="truncate font-medium">{c.n}</span>
                    <span className="shrink-0 text-xs text-slate-500">{formatPhone(c.p) || c.p}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {pickError && <p className="text-sm text-red-700">{pickError}</p>}
        {!hasPicker && (
          <div className="rounded-lg bg-paper px-3 py-2 text-xs text-slate-600">
            {savedCount > 0 ? (
              <p>
                📇 {savedCount} contatos do celular salvos neste aparelho. Digite o nome que eles aparecem.{" "}
                <label className="cursor-pointer font-semibold text-navy underline">
                  Atualizar<input type="file" accept=".vcf,text/vcard,text/x-vcard" className="sr-only" onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ""; }} />
                </label>
                {" · "}
                <button type="button" className="font-semibold text-navy underline" onClick={() => { clearContacts(); setLocal([]); setImportMsg(""); }}>Remover</button>
              </p>
            ) : (
              <p>
                Quer que os contatos do celular apareçam enquanto digita?{" "}
                <button type="button" className="font-semibold text-navy underline" onClick={() => setShowHelp(!showHelp)}>Importar contatos</button>
              </p>
            )}
            {showHelp && savedCount === 0 && (
              <div className="mt-2 space-y-2">
                {ios ? (
                  <ol className="list-decimal space-y-0.5 pl-4">
                    <li>Abra o app <b>Contatos</b> do iPhone e toque em <b>Listas</b> (canto de cima, à esquerda).</li>
                    <li>Segure o dedo em <b>Todos os Contatos</b> e toque em <b>Exportar</b>, depois em <b>OK</b>.</li>
                    <li>Escolha <b>Salvar em Arquivos</b> e salve.</li>
                    <li>Volte aqui e toque no botão abaixo para escolher esse arquivo.</li>
                  </ol>
                ) : (
                  <p>Exporte os contatos do celular ou do Google Contatos como arquivo <b>.vcf</b> (vCard) e escolha o arquivo abaixo.</p>
                )}
                <label className="inline-block cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:border-navy">
                  Escolher arquivo de contatos
                  <input type="file" accept=".vcf,text/vcard,text/x-vcard" className="sr-only" onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ""; }} />
                </label>
                <p className="text-slate-500">Os contatos ficam guardados só neste aparelho, não vão para o sistema. Só vira cliente quem você agendar.</p>
              </div>
            )}
            {importMsg && <p className="mt-1 font-medium text-navy">{importMsg}</p>}
          </div>
        )}
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold text-navy">Serviços</h2>
        <div className="flex flex-wrap gap-2">
          {props.services.map((s) => (
            <label key={s.id} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 px-3 py-1.5 text-sm has-[:checked]:border-navy has-[:checked]:bg-navy has-[:checked]:text-white">
              <input
                type="checkbox" name="service_ids" value={s.id} className="sr-only"
                checked={selected.includes(s.id)}
                onChange={(e) => { setTime(""); setSelected(e.target.checked ? [...selected, s.id] : selected.filter((x) => x !== s.id)); }}
              />
              {s.name} · {formatDuration(s.duration_min)}
            </label>
          ))}
        </div>
        {summary && (
          <p className="text-sm text-slate-600">
            Total: <b>{formatDuration(summary.duration)}</b>
            {summary.price !== null && <> · <b>{formatMoney(summary.price)}</b></>}
          </p>
        )}
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold text-navy">Quando</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {props.professionals.length > 1 ? (
            <div>
              <label className="label">Profissional</label>
              <select name="professional_id" value={professionalId} onChange={(e) => { setTime(""); setProfessionalId(e.target.value); }} className="input">
                {props.professionals.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
          ) : (
            <input type="hidden" name="professional_id" value={professionalId} />
          )}
          <div>
            <label className="label">Data</label>
            <input type="date" name="date" value={date} onChange={(e) => { setTime(""); setDate(e.target.value); }} required className="input" />
          </div>
        </div>

        {!selected.length ? (
          <p className="text-sm text-slate-500">Escolha os serviços para ver os horários livres.</p>
        ) : loading || slots === null ? (
          <p className="text-sm text-slate-500">Buscando horários...</p>
        ) : (
          <div>
            <p className="label">Horários livres</p>
            {slots.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhum horário livre nesse dia. Você pode digitar um horário abaixo para encaixar.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {slots.map((t) => (
                  <button
                    type="button" key={t} onClick={() => setTime(t)}
                    className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${time === t ? "border-coral bg-coral text-white" : "border-slate-300 bg-white hover:border-navy"}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="max-w-48">
          <label className="label">Horário</label>
          <input type="time" name="time" value={time} onChange={(e) => setTime(e.target.value)} required className="input" />
        </div>
      </section>

      <section className="card space-y-3">
        <label className="label">Observação (opcional)</label>
        <input name="notes" className="input" placeholder="Ex.: prefere máquina 2 nas laterais" value={client.notes} onChange={(e) => { const notes = e.target.value; setClient((c) => ({ ...c, notes })); }} />
      </section>

      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      {state?.conflict && (
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="force" className="h-4 w-4 accent-coral" /> Encaixar mesmo assim
        </label>
      )}
      <div className="flex gap-3 pb-6">
        <button className="btn-primary px-6" disabled={pending}>{pending ? "Salvando..." : "Marcar horário"}</button>
        <Link href={`/painel?d=${date}`} className="btn-ghost">Cancelar</Link>
      </div>
    </form>
  );
}

/** Depois de marcar: mostra a confirmação para mandar ao cliente no WhatsApp. */
function BookedCard({ booked: b }: { booked: Booked }) {
  const [sent, setSent] = useState(false);
  return (
    <div className="space-y-4">
      <section className="card space-y-3">
        <p className="text-lg font-semibold text-navy">Horário marcado ✓</p>

        {!b.confirmEnabled ? (
          <p className="text-sm text-slate-500">A confirmação pelo WhatsApp está desligada em Ajustes.</p>
        ) : b.auto === "sent" ? (
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            Confirmação enviada no WhatsApp de {b.customerName} ✓
          </p>
        ) : !b.phone ? (
          <p className="text-sm text-slate-500">
            {b.customerName} ficou sem WhatsApp cadastrado, então não dá para mandar a confirmação.
          </p>
        ) : (
          <>
            <p className="text-sm text-slate-600">Mande a confirmação para {b.customerName}:</p>
            <pre className="whitespace-pre-wrap rounded-lg bg-paper px-3 py-2 font-sans text-sm text-slate-700">{b.message}</pre>
            <a
              href={whatsappLink(b.phone, b.message)} target="_blank" rel="noreferrer"
              onClick={() => setSent(true)}
              className="btn-primary w-full justify-center sm:w-auto"
            >
              {sent ? "Abrir de novo no WhatsApp" : "📩 Enviar confirmação no WhatsApp"}
            </a>
            <p className="hint">
              Abre o seu WhatsApp com a mensagem pronta, é só tocar em enviar. Se o celular tiver o WhatsApp e o WhatsApp Business, ele pergunta qual usar.
            </p>
            {b.auto === "no_quota" && <p className="text-xs text-amber-700">As mensagens automáticas do seu plano acabaram este mês.</p>}
            {b.auto === "failed" && <p className="text-xs text-amber-700">O envio automático falhou desta vez. Mande pelo botão.</p>}
          </>
        )}
      </section>
      <div className="flex flex-wrap gap-3 pb-6">
        <Link href={`/painel?d=${b.date}`} className="btn-dark">Ver agenda</Link>
        <a href={`/painel/novo?d=${b.date}`} className="btn-ghost">Marcar outro horário</a>
      </div>
    </div>
  );
}
