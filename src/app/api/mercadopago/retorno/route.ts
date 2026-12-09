import { NextResponse, type NextRequest } from "next/server";
import { processPayment, syncPreapproval } from "@/lib/mercadopago";

// Volta do Mercado Pago depois do pagamento. Confere na hora (sem esperar o aviso)
// e leva o dono de volta para a tela de assinatura.

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const paymentId = q.get("payment_id") ?? q.get("collection_id");
  const preapprovalId = q.get("preapproval_id");
  let result = "pendente";
  try {
    if (paymentId && /^\d+$/.test(paymentId)) {
      if (await processPayment(paymentId)) result = "ok";
      else if (q.get("status") === "rejected" || q.get("collection_status") === "rejected") result = "recusado";
    } else if (preapprovalId && /^[\w-]{1,64}$/.test(preapprovalId)) {
      const pre = await syncPreapproval(preapprovalId);
      if (pre?.status === "authorized") result = "assinatura";
    } else if (q.get("status") === "null" || q.get("status") === "failure") {
      result = "cancelado";
    }
  } catch (e) {
    console.error("[mercadopago] retorno:", e);
  }
  const url = request.nextUrl.clone();
  url.pathname = "/painel/assinatura";
  url.search = `?pagamento=${result}`;
  return NextResponse.redirect(url);
}
