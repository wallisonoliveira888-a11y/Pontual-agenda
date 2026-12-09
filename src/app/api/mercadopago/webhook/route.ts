import type { NextRequest } from "next/server";
import { processAuthorizedPayment, processPayment, syncPreapproval } from "@/lib/mercadopago";

// Aviso automático do Mercado Pago (webhook). Configurado no painel do Mercado Pago em
// Suas integrações > Webhooks, e também enviado junto de cada cobrança.
// O conteúdo do aviso não é confiável: só usamos o id e buscamos tudo na API do Mercado Pago.

export const dynamic = "force-dynamic";

async function handle(type: string | null, id: string | null) {
  if (!type || !id || !/^[\w-]{1,64}$/.test(id)) return;
  if (type === "payment") await processPayment(id);
  else if (type === "subscription_preapproval" || type === "preapproval") await syncPreapproval(id);
  else if (type === "subscription_authorized_payment" || type === "authorized_payment") await processAuthorizedPayment(id);
}

export async function POST(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  let body: { type?: string; topic?: string; data?: { id?: string | number }; resource?: string } = {};
  try {
    body = await request.json();
  } catch {
    // alguns avisos antigos vêm sem corpo, só com ?topic=&id=
  }
  const type = body.type ?? body.topic ?? q.get("type") ?? q.get("topic");
  const rawId = body.data?.id ?? q.get("data.id") ?? q.get("id") ?? body.resource?.split("/").pop() ?? null;
  try {
    await handle(type, rawId == null ? null : String(rawId));
  } catch (e) {
    console.error("[mercadopago] webhook falhou:", type, rawId, e);
    // 500 faz o Mercado Pago tentar de novo mais tarde
    return new Response("erro", { status: 500 });
  }
  return new Response("ok");
}

export async function GET() {
  return new Response("ok");
}
