import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Cliente com a chave secreta do Supabase (service_role). Só roda no servidor.
 * Usado para gravar a assinatura depois de conferir o pagamento no Mercado Pago.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Falta configurar SUPABASE_SERVICE_ROLE_KEY na Vercel.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
