"use client";

import { useState, useTransition } from "react";
import { savePrepay, type ActionState } from "./actions";
import { PIX_KEY_TYPES, type PixKeyType, type PrepayRules } from "@/lib/pix";
import { moneyInputValue } from "@/lib/format";

const FAULTS = [1, 2, 3, 4, 5];
const HOLD = [[15, "15 minutos"], [30, "30 minutos"], [60, "1 hora"], [120, "2 horas"], [360, "6 horas"], [1440, "1 dia"]] as const;

export function PrepaySettings({ enabled, rules: r, hasPhone }: { enabled: boolean; rules: PrepayRules | null; hasPhone: boolean }) {
  const [on, setOn] = useState(enabled);
  const [keyType, setKeyType] = useState<PixKeyType>(r?.key_type ?? "telefone");
  const [charge, setCharge] = useState(r?.charge_mode === "percent" ? String(r.percent) : "fixed");
  const [state, setState] = useState<ActionState>();
  const [pending, start] = useTransition();
  const faults = r?.fault_limit ?? 2;

  return (
    <form
      className="card space-y-4"
      // onSubmit (e não action) para não apagar o que foi digitado quando algum campo está errado
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        start(async () => setState(await savePrepay(data)));
      }}
    >
      <h2 className="font-semibold text-navy">Pix antecipado para quem faltou</h2>
      <label className="flex items-start gap-3">
        <input type="checkbox" name="prepay_enabled" checked={on} onChange={(e) => setOn(e.target.checked)} className="mt-1 h-4 w-4 accent-coral" />
        <span className="text-sm"><span className="font-semibold">Pedir um Pix antes de confirmar</span><br /><span className="text-slate-500">Quem já faltou só consegue marcar pelo link depois de fazer um Pix para você. O dinheiro cai direto na sua chave e você confirma na agenda.</span></span>
      </label>
      {on && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="pix-tipo">Tipo da chave Pix</label>
              <select id="pix-tipo" name="key_type" value={keyType} onChange={(e) => setKeyType(e.target.value as PixKeyType)} className="input">
                {PIX_KEY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="pix-chave">Sua chave Pix</label>
              <input id="pix-chave" name="pix_key" required defaultValue={r?.pix_key ?? ""} placeholder={PIX_KEY_TYPES.find((t) => t.value === keyType)?.placeholder} className="input" />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="pix-nome">Nome de quem recebe</label>
              <input id="pix-nome" name="holder_name" required maxLength={60} defaultValue={r?.holder_name ?? ""} className="input" placeholder="Como aparece no banco" />
              <p className="hint mt-1">A chave e o nome só aparecem para o cliente que precisa pagar. Faça um teste antes de divulgar.</p>
            </div>
            <div>
              <label className="label" htmlFor="pix-faltas">Pedir o Pix de quem já faltou</label>
              <select id="pix-faltas" name="fault_limit" defaultValue={faults} className="input">
                {(FAULTS.includes(faults) ? FAULTS : [...FAULTS, faults]).map((v) => <option key={v} value={v}>{v} {v === 1 ? "vez" : "vezes"} ou mais</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="pix-tempo">Guardar o horário por</label>
              <select id="pix-tempo" name="hold_minutes" defaultValue={r?.hold_minutes ?? 30} className="input">
                {HOLD.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <p className="hint mt-1">Se o cliente não avisar que pagou nesse tempo, o horário é liberado.</p>
            </div>
            <div>
              <label className="label" htmlFor="pix-valor-tipo">Quanto cobrar</label>
              <select id="pix-valor-tipo" name="charge" value={charge} onChange={(e) => setCharge(e.target.value)} className="input">
                <option value="fixed">Um valor fixo</option>
                <option value="50">Metade do serviço</option>
                <option value="100">O valor todo do serviço</option>
              </select>
            </div>
            {charge === "fixed" ? (
              <div>
                <label className="label" htmlFor="pix-valor">Valor do Pix (R$)</label>
                <input id="pix-valor" name="amount" inputMode="decimal" defaultValue={moneyInputValue(r?.amount_cents ?? 2000)} className="input" />
              </div>
            ) : (
              <p className="hint self-center">Serviço sem preço cadastrado: o cliente é orientado a combinar o valor com você.</p>
            )}
          </div>
          <label className="flex items-start gap-3">
            <input type="checkbox" name="reset_after_visit" defaultChecked={r?.reset_after_visit ?? true} className="mt-1 h-4 w-4 accent-coral" />
            <span className="text-sm"><span className="font-semibold">Pagou e veio, volta ao normal</span><br /><span className="text-slate-500">As faltas antigas deixam de contar. Desligado: continua pagando antes até você liberar na ficha do cliente.</span></span>
          </label>
          <div>
            <label className="label" htmlFor="pix-recado">Recado sobre o Pix (opcional)</label>
            <textarea id="pix-recado" name="note" rows={2} maxLength={200} defaultValue={r?.note ?? ""} className="input" placeholder="Ex.: O valor é descontado no dia. Em caso de falta, não é devolvido." />
          </div>
          {!hasPhone && <p className="hint">Cadastre seu WhatsApp nos dados abaixo para o cliente conseguir mandar o comprovante.</p>}
        </>
      )}
      <div className="flex items-center gap-3">
        <button className="btn-dark" disabled={pending}>{pending ? "Salvando..." : "Salvar Pix antecipado"}</button>
        {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
        {state?.ok && !state.error && <span key={state.ok} className="animate-saved text-sm text-emerald-700">Salvo ✓</span>}
      </div>
    </form>
  );
}
