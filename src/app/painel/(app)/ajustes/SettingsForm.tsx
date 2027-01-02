"use client";

import { useActionState } from "react";
import { saveSettings } from "./actions";
import type { Business } from "@/lib/types";
import { formatPhone, moneyInputValue } from "@/lib/format";
import { ConfirmMessage, type AutoInfo } from "./ConfirmMessage";
import { ReminderSettings } from "./ReminderSettings";
import Link from "next/link";
import { MODULE_NAMES, planWith, type ModuleId } from "@/lib/plans";
import { SEGMENTS, getSegment } from "@/lib/segments";

/** Função que o plano atual não inclui: mostra o cadeado e o plano que libera. */
function Locked({ module }: { module: ModuleId }) {
  const plan = planWith(module);
  return (
    <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm">
      <span aria-hidden className="mt-0.5">🔒</span>
      <span className="flex-1"><span className="font-semibold text-slate-700">{MODULE_NAMES[module]}</span><br /><span className="text-slate-500">Disponível {plan ? `a partir do plano ${plan.name}` : "em outro plano"}. Seus dados ficam guardados.</span></span>
      <Link href="/painel/assinatura" className="btn-ghost shrink-0 px-3 py-1.5 text-xs">Ver planos</Link>
    </div>
  );
}

const MIN_ADVANCE = [
  [0, "Sem mínimo"], [15, "15 minutos"], [30, "30 minutos"], [60, "1 hora"], [120, "2 horas"],
  [180, "3 horas"], [360, "6 horas"], [720, "12 horas"], [1440, "1 dia"], [2880, "2 dias"],
] as const;
const MAX_DAYS = [7, 14, 21, 30, 45, 60, 90];
const BUFFER = [0, 5, 10, 15, 20, 30];
const STEP = [10, 15, 20, 30, 60];

export function SettingsForm({ business: b, whatsappAuto, link, locked = [] }: { business: Business; whatsappAuto: AutoInfo; link: string; locked?: ModuleId[] }) {
  const [state, action, pending] = useActionState(saveSettings, undefined);
  const isLocked = (m: ModuleId) => locked.includes(m);
  const seg = getSegment(b.business_type);
  return (
    <form action={action} className="space-y-6">
      <section className="card space-y-4">
        <h2 className="font-semibold text-navy">Dados do estabelecimento</h2>
        <div>
          <label className="label">Nome</label>
          <input name="name" defaultValue={b.name} required className="input" />
        </div>
        <div>
          <label className="label">Ramo</label>
          <select name="business_type" defaultValue={seg.id} className="input">
            {SEGMENTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <p className="hint mt-1">Muda os exemplos das telas (no automotivo, o link também pede veículo e placa). Seus serviços continuam como estão.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">WhatsApp / telefone</label>
            <input name="phone" inputMode="tel" defaultValue={formatPhone(b.phone)} placeholder="(41) 99999-9999" className="input" />
          </div>
          <div>
            <label className="label">Endereço</label>
            <input name="address" defaultValue={b.address ?? ""} placeholder="Rua, número, bairro, cidade" className="input" />
          </div>
        </div>
        <div>
          <label className="label">Recado para o cliente (aparece no link)</label>
          <textarea name="about" defaultValue={b.about ?? ""} rows={2} maxLength={300} className="input" placeholder="Ex.: Chegue 5 minutos antes. Aceitamos Pix e cartão." />
        </div>
      </section>

      {isLocked("gallery") ? (
        <section className="card space-y-4">
          <h2 className="font-semibold text-navy">Fotos de antes e depois</h2>
          <Locked module="gallery" />
        </section>
      ) : b.gallery_enabled !== undefined && (
        <section className="card space-y-3">
          <h2 className="font-semibold text-navy">Fotos de antes e depois</h2>
          <label className="flex items-start gap-3">
            <input type="checkbox" name="gallery_enabled" defaultChecked={b.gallery_enabled} className="mt-1 h-4 w-4 accent-coral" />
            <span className="text-sm"><span className="font-semibold">Mostrar fotos dos meus trabalhos no link</span><br /><span className="text-slate-500">O cliente vê as fotos de antes e depois quando abre o link para agendar.</span></span>
          </label>
          <Link href="/painel/galeria" className="btn-ghost px-4 py-2">📷 Colocar e organizar as fotos</Link>
        </section>
      )}

      <section className="card space-y-4">
        <h2 className="font-semibold text-navy">Como o cliente agenda</h2>
        <div className="space-y-2">
          {[
            ["auto", "O cliente agenda sozinho", "O horário já fica confirmado na hora."],
            ["approval", "O cliente pede e eu confirmo", "O pedido aparece na agenda e você aceita ou recusa."],
            ["off", "Só eu marco os horários", "O link mostra seus contatos, mas não deixa agendar."],
          ].map(([value, title, desc]) => (
            <label key={value} className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 has-[:checked]:border-coral has-[:checked]:bg-coral/5">
              <input type="radio" name="booking_mode" value={value} defaultChecked={b.booking_mode === value} className="mt-1 accent-coral" />
              <span><span className="block text-sm font-semibold">{title}</span><span className="text-sm text-slate-500">{desc}</span></span>
            </label>
          ))}
        </div>
        <label className="flex items-start gap-3">
          <input type="checkbox" name="allow_choose_professional" defaultChecked={b.allow_choose_professional} className="mt-1 h-4 w-4 accent-coral" />
          <span className="text-sm"><span className="font-semibold">Cliente escolhe o profissional</span><br /><span className="text-slate-500">Desligado: o sistema escolhe quem estiver livre.</span></span>
        </label>
      </section>

      {b.home_service_mode !== undefined && (
        <section className="card space-y-3">
          <div>
            <h2 className="font-semibold text-navy">Atendimento a domicílio</h2>
            <p className="text-sm text-slate-500">Você vai até o cliente? O link pede o endereço e ele aparece no horário, na sua agenda, com atalho para o mapa.</p>
          </div>
          {[
            ["off", "Não atendo a domicílio", "O link não pede endereço."],
            ["only", "Só atendo a domicílio", "Todo cliente precisa informar o endereço para agendar."],
            ["both", "Atendo no local e a domicílio", "O cliente escolhe. Só informa o endereço se quiser que você vá até ele."],
          ].map(([value, title, desc]) => (
            <label key={value} className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 has-[:checked]:border-coral has-[:checked]:bg-coral/5">
              <input type="radio" name="home_service_mode" value={value} defaultChecked={b.home_service_mode === value} className="mt-1 accent-coral" />
              <span><span className="block text-sm font-semibold">{title}</span><span className="text-sm text-slate-500">{desc}</span></span>
            </label>
          ))}
          <p className="hint">O tempo para chegar até o cliente não é calculado. Se precisar, aumente o intervalo entre clientes logo abaixo.</p>
        </section>
      )}

      <ConfirmMessage business={b} auto={whatsappAuto} />

      {isLocked("reminders") ? (
        <section className="card space-y-4">
          <h2 className="font-semibold text-navy">Lembretes pelo WhatsApp</h2>
          <Locked module="reminders" />
        </section>
      ) : b.reminder_enabled !== undefined && <ReminderSettings business={b} auto={whatsappAuto} link={link} />}

      <section className="card space-y-4">
        <h2 className="font-semibold text-navy">Regras de horário</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Antecedência mínima</label>
            <select name="min_advance_minutes" defaultValue={b.min_advance_minutes} className="input">
              {MIN_ADVANCE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              {!MIN_ADVANCE.some(([v]) => v === b.min_advance_minutes) && <option value={b.min_advance_minutes}>{b.min_advance_minutes} min</option>}
            </select>
            <p className="hint mt-1">Ex.: 1 hora = ninguém marca para daqui a 20 minutos.</p>
          </div>
          <div>
            <label className="label">Agendar com até</label>
            <select name="max_advance_days" defaultValue={b.max_advance_days} className="input">
              {MAX_DAYS.map((v) => <option key={v} value={v}>{v} dias de antecedência</option>)}
              {!MAX_DAYS.includes(b.max_advance_days) && <option value={b.max_advance_days}>{b.max_advance_days} dias</option>}
            </select>
          </div>
          <div>
            <label className="label">Intervalo entre clientes</label>
            <select name="buffer_minutes" defaultValue={b.buffer_minutes} className="input">
              {BUFFER.map((v) => <option key={v} value={v}>{v === 0 ? "Sem intervalo" : `${v} minutos`}</option>)}
            </select>
            <p className="hint mt-1">Tempo livre depois de cada atendimento (limpeza, descanso).</p>
          </div>
          <div>
            <label className="label">Horários aparecem a cada</label>
            <select name="slot_step_minutes" defaultValue={b.slot_step_minutes} className="input">
              {STEP.map((v) => <option key={v} value={v}>{v === 60 ? "1 hora" : `${v} minutos`}</option>)}
            </select>
            <p className="hint mt-1">Ex.: 15 min = 9:00, 9:15, 9:30...</p>
          </div>
        </div>
        <p className="hint">O horário de almoço e os dias de trabalho ficam em Equipe.</p>
      </section>

      <section className="card space-y-4">
        <h2 className="font-semibold text-navy">Atendimento e caixa</h2>
        <label className="flex items-start gap-3">
          <input type="checkbox" name="ask_payment" defaultChecked={b.ask_payment} className="mt-1 h-4 w-4 accent-coral" />
          <span className="text-sm"><span className="font-semibold">Perguntar a forma de pagamento ao concluir</span><br /><span className="text-slate-500">Dinheiro, Pix, cartão e o valor cobrado. Desligado: conclui com um toque.</span></span>
        </label>
        {isLocked("finance") ? <Locked module="finance" /> : (
          <>
        <label className="flex items-start gap-3">
          <input type="checkbox" name="cash_closing_enabled" defaultChecked={b.cash_closing_enabled} className="mt-1 h-4 w-4 accent-coral" />
          <span className="text-sm"><span className="font-semibold">Fechamento de caixa</span><br /><span className="text-slate-500">No fim do dia, confere o dinheiro da gaveta com o que foi recebido.</span></span>
        </label>
        <label className="flex items-start gap-3">
          <input type="checkbox" name="expenses_enabled" defaultChecked={b.expenses_enabled} className="mt-1 h-4 w-4 accent-coral" />
          <span className="text-sm"><span className="font-semibold">Despesas e lucro</span><br /><span className="text-slate-500">Lança aluguel, contas e compras, e o Caixa mostra quanto sobrou. Desligado: o Caixa mostra só o faturamento.</span></span>
        </label>
          </>
        )}
        {isLocked("packages") ? <Locked module="packages" /> : b.packages_enabled !== undefined && (
          <label className="flex items-start gap-3">
            <input type="checkbox" name="packages_enabled" defaultChecked={b.packages_enabled} className="mt-1 h-4 w-4 accent-coral" />
            <span className="text-sm"><span className="font-semibold">Pacotes e planos mensais</span><br /><span className="text-slate-500">Venda pacotes (ex.: {seg.ex.pack} pagos antes) e planos por mês. Ao concluir, escolha &quot;Pacote&quot; e o atendimento é descontado sozinho. A venda entra no Caixa no dia em que foi paga.</span></span>
          </label>
        )}
        {isLocked("commissions") ? <Locked module="commissions" /> : b.commissions_enabled !== undefined && (
          <label className="flex items-start gap-3">
            <input type="checkbox" name="commissions_enabled" defaultChecked={b.commissions_enabled} className="mt-1 h-4 w-4 accent-coral" />
            <span className="text-sm"><span className="font-semibold">Comissão dos profissionais</span><br /><span className="text-slate-500">Você define a porcentagem de cada um em Equipe. Ao concluir o atendimento a comissão é calculada sozinha, aparece em Comissões e entra como despesa no lucro.</span></span>
          </label>
        )}
        {isLocked("stock") ? <Locked module="stock" /> : b.stock_enabled !== undefined && (
          <label className="flex items-start gap-3">
            <input type="checkbox" name="stock_enabled" defaultChecked={b.stock_enabled} className="mt-1 h-4 w-4 accent-coral" />
            <span className="text-sm"><span className="font-semibold">Estoque e ficha de consumo</span><br /><span className="text-slate-500">Cadastre produtos e quanto cada serviço gasta. Ao concluir o atendimento, o material sai sozinho do estoque, o custo entra no lucro e você é avisado quando estiver acabando.</span></span>
          </label>
        )}
        {isLocked("sales") ? <Locked module="sales" /> : b.sales_enabled !== undefined && (
          <label className="flex items-start gap-3">
            <input type="checkbox" name="sales_enabled" defaultChecked={b.sales_enabled} className="mt-1 h-4 w-4 accent-coral" />
            <span className="text-sm"><span className="font-semibold">Venda de produtos</span><br /><span className="text-slate-500">Venda {seg.ex.productSale} etc. junto com o atendimento, direto na agenda. O valor soma na conta do cliente, sai do estoque e aparece separado no Caixa.</span></span>
          </label>
        )}
        {!isLocked("finance") && (
        <div>
          <label className="label">Dias que ficaram sem finalizar</label>
          <select name="pending_days_mode" defaultValue={b.pending_days_mode} className="input">
            <option value="warn">Avisar na agenda</option>
            <option value="lock">Travar a agenda até finalizar</option>
            <option value="off">Não avisar</option>
          </select>
        </div>
        )}
      </section>

      {isLocked("loyalty") ? (
        <section className="card space-y-4">
          <h2 className="font-semibold text-navy">Programa de fidelidade</h2>
          <Locked module="loyalty" />
        </section>
      ) : b.loyalty_enabled !== undefined && (
        <section className="card space-y-4">
          <h2 className="font-semibold text-navy">Programa de fidelidade</h2>
          <label className="flex items-start gap-3">
            <input type="checkbox" name="loyalty_enabled" defaultChecked={b.loyalty_enabled} className="mt-1 h-4 w-4 accent-coral" />
            <span className="text-sm"><span className="font-semibold">Cartão de selos</span><br /><span className="text-slate-500">Cada atendimento concluído vale um selo. Completou o cartão, ganha o prêmio. A agenda avisa quando o cliente tem prêmio e ele vê os selos ao agendar pelo link.</span></span>
          </label>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label">Selos para ganhar</label>
              <select name="loyalty_goal" defaultValue={b.loyalty_goal ?? 10} className="input">
                {[5, 6, 8, 10, 12, 15, 20].map((v) => <option key={v} value={v}>{v} atendimentos</option>)}
                {![5, 6, 8, 10, 12, 15, 20].includes(b.loyalty_goal ?? 10) && <option value={b.loyalty_goal}>{b.loyalty_goal} atendimentos</option>}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="label">Prêmio</label>
              <input name="loyalty_reward" maxLength={80} defaultValue={b.loyalty_reward ?? seg.ex.loyaltyReward} className="input" placeholder={`Ex.: ${seg.ex.loyaltyReward}`} />
            </div>
            <div>
              <label className="label">Valor mínimo para ganhar selo</label>
              <input name="loyalty_min" inputMode="decimal" defaultValue={b.loyalty_min_cents ? moneyInputValue(b.loyalty_min_cents) : ""} className="input" placeholder="Qualquer valor" />
            </div>
          </div>
          <p className="hint">Atendimentos de graça (como o próprio prêmio) não contam selo. Os selos contam a partir do dia em que você ligou o programa.</p>
        </section>
      )}

      {isLocked("reviews") ? (
        <section className="card space-y-4">
          <h2 className="font-semibold text-navy">Avaliação do atendimento</h2>
          <Locked module="reviews" />
        </section>
      ) : b.reviews_enabled !== undefined && (
        <section className="card space-y-4">
          <h2 className="font-semibold text-navy">Avaliação do atendimento</h2>
          <label className="flex items-start gap-3">
            <input type="checkbox" name="reviews_enabled" defaultChecked={b.reviews_enabled} className="mt-1 h-4 w-4 accent-coral" />
            <span className="text-sm"><span className="font-semibold">Pedir avaliação depois do atendimento</span><br /><span className="text-slate-500">Nos atendimentos concluídos aparece o botão &quot;Pedir avaliação&quot;, que abre o WhatsApp com um link para o cliente dar de 1 a 5 estrelas.</span></span>
          </label>
          <div>
            <label className="label">Link para avaliar no Google (opcional)</label>
            <input name="google_review_url" type="url" defaultValue={b.google_review_url ?? ""} className="input" placeholder="https://g.page/r/.../review" />
            <p className="hint mt-1">Quem der 5 estrelas é convidado a avaliar também no Google. Pegue o link no Perfil da Empresa no Google › &quot;Pedir avaliações&quot;.</p>
          </div>
          <label className="flex items-start gap-3">
            <input type="checkbox" name="reviews_public" defaultChecked={b.reviews_public} className="mt-1 h-4 w-4 accent-coral" />
            <span className="text-sm"><span className="font-semibold">Mostrar a nota no meu link</span><br /><span className="text-slate-500">O cliente vê a média de estrelas e os últimos comentários antes de agendar.</span></span>
          </label>
        </section>
      )}

      <div className="flex items-center gap-3 pb-6">
        <button className="btn-primary px-6" disabled={pending}>{pending ? "Salvando..." : "Salvar ajustes"}</button>
        {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
        {state?.ok && !state.error && <span className="text-sm text-emerald-700">Salvo ✓</span>}
      </div>
    </form>
  );
}
