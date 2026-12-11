import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { accessOf, type Access, type Subscription } from "@/lib/subscription";

export type AdminBusiness = {
  id: string;
  name: string;
  slug: string;
  business_type: string;
  phone: string | null;
  owner_id: string;
  created_at: string;
};

export type Payment = {
  id: string;
  business_id: string;
  mp_payment_id: string;
  plan: string;
  period: string;
  months: number;
  amount_cents: number;
  recurring: boolean;
  paid_until_after: string;
  created_at: string;
};

export type Row = {
  business: AdminBusiness;
  sub: Subscription | null;
  access: Access;
  ownerEmail: string | null;
  paidTotal: number;
  lastPayment: Payment | null;
  professionals: number;
};

/** E-mail de login de cada dono (até 1.000 por página). */
export async function ownerEmails(): Promise<Map<string, string>> {
  const admin = createAdminClient();
  const map = new Map<string, string>();
  try {
    for (let page = 1; page <= 20; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error || !data) {
        if (error) console.error("[admin] listUsers:", error.message);
        break;
      }
      for (const u of data.users) if (u.email) map.set(u.id, u.email);
      if (data.users.length < 1000) break;
    }
  } catch (e) {
    console.error("[admin] listUsers:", e);
  }
  return map;
}

export async function loadRows(): Promise<Row[]> {
  const admin = createAdminClient();
  const [biz, subs, pays, pros, emails] = await Promise.all([
    admin.from("businesses").select("id, name, slug, business_type, phone, owner_id, created_at").order("created_at", { ascending: false }).limit(5000),
    admin.from("subscriptions").select("*").limit(5000),
    admin.from("subscription_payments").select("*").order("created_at", { ascending: false }).limit(10000),
    admin.from("professionals").select("business_id").eq("active", true).limit(20000),
    ownerEmails(),
  ]);
  if (biz.error) throw new Error(`Erro ao carregar estabelecimentos: ${biz.error.message}`);
  const subBy = new Map((subs.data ?? []).map((s: Subscription) => [s.business_id, s]));
  const payBy = new Map<string, Payment[]>();
  for (const p of (pays.data ?? []) as Payment[]) payBy.set(p.business_id, [...(payBy.get(p.business_id) ?? []), p]);
  const proCount = new Map<string, number>();
  for (const p of pros.data ?? []) proCount.set(p.business_id, (proCount.get(p.business_id) ?? 0) + 1);

  return ((biz.data ?? []) as AdminBusiness[]).map((b) => {
    const sub = subBy.get(b.id) ?? null;
    const list = payBy.get(b.id) ?? [];
    return {
      business: b,
      sub,
      // Sem linha de assinatura o app não bloqueia ninguém, mas aqui mostramos como "sem assinatura"
      access: accessOf(sub),
      ownerEmail: emails.get(b.owner_id) ?? null,
      paidTotal: list.reduce((s, p) => s + p.amount_cents, 0),
      lastPayment: list[0] ?? null,
      professionals: proCount.get(b.id) ?? 0,
    };
  });
}
