import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPeriod, getPlan, priceFor, type PeriodId, type PlanId } from "@/lib/plans";
import type { Subscription } from "@/lib/subscription";

// Integração com o Mercado Pago.
// Segurança: nunca confiamos no que chega no aviso (webhook). Sempre buscamos o pagamento
// direto na API do Mercado Pago com o Access Token antes de liberar qualquer coisa.

const API = "https://api.mercadopago.com";

function token() {
  const t = process.env.MP_ACCESS_TOKEN;
  if (!t) throw new Error("Falta configurar MP_ACCESS_TOKEN na Vercel.");
  return t;
}

async function mp<T>(path: string, init?: { method?: string; body?: unknown; idempotencyKey?: string }): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: init?.method ?? "GET",
    headers: {
      Authorization: `Bearer ${token()}`,
      "Content-Type": "application/json",
      ...(init?.idempotencyKey ? { "X-Idempotency-Key": init.idempotencyKey } : {}),
    },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) {
    console.error(`[mercadopago] ${init?.method ?? "GET"} ${path} -> ${res.status} ${text.slice(0, 500)}`);
    throw new Error(`Mercado Pago respondeu ${res.status}`);
  }
  return (text ? JSON.parse(text) : {}) as T;
}

// ---------------------------------------------------------------------------
// Referência que vai junto de cada cobrança: pontual:<estabelecimento>:<plano>:<período>:<código>

type Ref = { businessId: string; plan: PlanId; period: PeriodId };

function makeRef(businessId: string, plan: PlanId, period: PeriodId) {
  return `pontual:${businessId}:${plan}:${period}:${Date.now().toString(36)}`;
}

export function parseRef(ref: string | null | undefined): Ref | null {
  const m = /^pontual:([0-9a-f-]{36}):([a-z]+):([a-z]+)(?::|$)/.exec(ref ?? "");
  if (!m || !getPlan(m[2]) || !getPeriod(m[3])) return null;
  return { businessId: m[1], plan: m[2] as PlanId, period: m[3] as PeriodId };
}

function title(plan: PlanId, period: PeriodId) {
  return `Pontual Agenda - Plano ${getPlan(plan)!.name} (${getPeriod(period)!.label.toLowerCase()})`;
}

async function updateSub(businessId: string, patch: Partial<Subscription>) {
  const admin = createAdminClient();
  const { error } = await admin
    .from("subscriptions")
    .upsert({ business_id: businessId, ...patch, updated_at: new Date().toISOString() }, { onConflict: "business_id" });
  if (error) throw new Error(`Erro ao salvar a assinatura: ${error.message}`);
}

// ---------------------------------------------------------------------------
// Pagamento único (Pix, cartão à vista ou parcelado, boleto) pelo Checkout Pro

export async function createOneTimeCheckout(opts: {
  businessId: string;
  email: string;
  plan: PlanId;
  period: PeriodId;
  siteUrl: string;
}): Promise<string> {
  const plan = getPlan(opts.plan)!;
  const period = getPeriod(opts.period)!;
  const ref = makeRef(opts.businessId, plan.id, period.id);
  const back = `${opts.siteUrl}/api/mercadopago/retorno`;
  const pref = await mp<{ id: string; init_point: string }>("/checkout/preferences", {
    method: "POST",
    body: {
      items: [
        {
          id: `${plan.id}-${period.id}`,
          title: title(plan.id, period.id),
          quantity: 1,
          unit_price: priceFor(plan, period) / 100,
          currency_id: "BRL",
        },
      ],
      payer: { email: opts.email },
      external_reference: ref,
      notification_url: `${opts.siteUrl}/api/mercadopago/webhook?source_news=webhooks`,
      back_urls: { success: back, pending: back, failure: back },
      auto_return: "approved",
      payment_methods: { installments: period.months },
      statement_descriptor: "PONTUALAGENDA",
    },
  });
  await updateSub(opts.businessId, { pending_ref: ref });
  return pref.init_point;
}

// ---------------------------------------------------------------------------
// Assinatura mensal com renovação automática no cartão

type Preapproval = {
  id: string;
  status: string; // pending | authorized | paused | cancelled
  external_reference: string | null;
  init_point?: string;
  next_payment_date?: string;
};

export async function createRecurringCheckout(opts: {
  businessId: string;
  payerEmail: string;
  plan: PlanId;
  siteUrl: string;
  /** Se ainda tem teste ou período pago, a 1ª cobrança fica para essa data */
  startAt: Date | null;
  previousPreapprovalId: string | null;
}): Promise<string> {
  const plan = getPlan(opts.plan)!;
  const period = getPeriod("mensal")!;
  const ref = makeRef(opts.businessId, plan.id, period.id);
  const auto: Record<string, unknown> = {
    frequency: 1,
    frequency_type: "months",
    transaction_amount: priceFor(plan, period) / 100,
    currency_id: "BRL",
  };
  if (opts.startAt && opts.startAt.getTime() > Date.now() + 3600_000) auto.start_date = opts.startAt.toISOString();
  const pre = await mp<Preapproval>("/preapproval", {
    method: "POST",
    body: {
      reason: title(plan.id, period.id),
      external_reference: ref,
      payer_email: opts.payerEmail,
      auto_recurring: auto,
      back_url: `${opts.siteUrl}/api/mercadopago/retorno`,
      status: "pending",
    },
  });
  // Troca de plano: cancela a renovação antiga para não cobrar duas vezes
  if (opts.previousPreapprovalId && opts.previousPreapprovalId !== pre.id) {
    await cancelPreapproval(opts.previousPreapprovalId).catch(() => {});
  }
  await updateSub(opts.businessId, { mp_preapproval_id: pre.id, mp_preapproval_status: pre.status, pending_ref: ref });
  return pre.init_point!;
}

export async function cancelPreapproval(id: string) {
  await mp(`/preapproval/${id}`, { method: "PUT", body: { status: "cancelled" } });
}

// ---------------------------------------------------------------------------
// Conferência dos pagamentos (webhook, volta do checkout e conferência ao abrir o painel)

type Payment = {
  id: number;
  status: string;
  transaction_amount: number;
  external_reference: string | null;
  operation_type?: string;
  metadata?: Record<string, unknown>;
};

/** Busca o pagamento no Mercado Pago e, se aprovado, estende o acesso. */
export async function processPayment(paymentId: string | number, fallbackRef?: string | null): Promise<boolean> {
  const pay = await mp<Payment>(`/v1/payments/${paymentId}`);
  return applyPayment(pay, fallbackRef);
}

async function applyPayment(pay: Payment, fallbackRef?: string | null): Promise<boolean> {
  if (pay.status !== "approved") return false;
  const ref = parseRef(pay.external_reference) ?? parseRef(fallbackRef);
  if (!ref) return false;
  const plan = getPlan(ref.plan)!;
  const period = getPeriod(ref.period)!;
  const amountCents = Math.round(pay.transaction_amount * 100);
  const recurring = pay.operation_type === "recurring_payment" || !!fallbackRef;
  // Pagamento único precisa bater com o preço (tolerância pequena para arredondamentos)
  if (!recurring && amountCents < priceFor(plan, period) * 0.95) {
    console.error(`[mercadopago] pagamento ${pay.id} com valor abaixo do esperado (${amountCents})`);
    return false;
  }
  const admin = createAdminClient();
  const { error } = await admin.rpc("apply_subscription_payment", {
    p_business_id: ref.businessId,
    p_payment_id: String(pay.id),
    p_plan: plan.id,
    p_period: period.id,
    p_months: period.months,
    p_amount_cents: amountCents,
    p_recurring: recurring,
  });
  if (error) throw new Error(`Erro ao registrar pagamento: ${error.message}`);
  return true;
}

/** Atualiza a situação da assinatura com renovação automática. */
export async function syncPreapproval(id: string): Promise<Preapproval | null> {
  const pre = await mp<Preapproval>(`/preapproval/${id}`);
  const ref = parseRef(pre.external_reference);
  if (!ref) return null;
  const admin = createAdminClient();
  const { data } = await admin.from("subscriptions").select("mp_preapproval_id").eq("business_id", ref.businessId).maybeSingle();
  // Só atualiza se for a assinatura atual (uma antiga cancelada não mexe na nova)
  if (!data?.mp_preapproval_id || data.mp_preapproval_id === pre.id) {
    await updateSub(ref.businessId, { mp_preapproval_id: pre.id, mp_preapproval_status: pre.status });
  }
  return pre;
}

type AuthorizedPayment = {
  id: number;
  preapproval_id: string;
  status: string;
  payment?: { id: number; status: string } | null;
};

/** Cobrança mensal da assinatura (aviso "subscription_authorized_payment"). */
export async function processAuthorizedPayment(id: string): Promise<boolean> {
  const ap = await mp<AuthorizedPayment>(`/authorized_payments/${id}`);
  if (!ap.payment?.id) return false;
  const pre = await mp<Preapproval>(`/preapproval/${ap.preapproval_id}`);
  return processPayment(ap.payment.id, pre.external_reference);
}

/**
 * Confere no Mercado Pago se caiu algum pagamento que o aviso ainda não trouxe.
 * Chamado quando o dono abre a tela de assinatura ou quando estaria bloqueado.
 */
export async function syncBusiness(sub: Subscription): Promise<void> {
  if (!process.env.MP_ACCESS_TOKEN || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  const tasks: Promise<unknown>[] = [];
  if (sub.pending_ref) {
    tasks.push(
      mp<{ results: Payment[] }>(`/v1/payments/search?external_reference=${encodeURIComponent(sub.pending_ref)}&sort=date_created&criteria=desc`)
        .then(async (r) => { for (const p of r.results ?? []) await applyPayment(p); }),
    );
  }
  if (sub.mp_preapproval_id) {
    const id = sub.mp_preapproval_id;
    tasks.push(
      syncPreapproval(id).then(async (pre) => {
        if (!pre) return;
        const r = await mp<{ results: AuthorizedPayment[] }>(`/authorized_payments/search?preapproval_id=${encodeURIComponent(id)}`);
        for (const ap of r.results ?? []) {
          if (ap.payment?.id && ap.payment.status === "approved") await processPayment(ap.payment.id, pre.external_reference);
        }
      }),
    );
  }
  const results = await Promise.allSettled(tasks);
  for (const r of results) if (r.status === "rejected") console.error("[mercadopago] conferência:", r.reason);
  await updateSub(sub.business_id, { synced_at: new Date().toISOString() }).catch(() => {});
}
