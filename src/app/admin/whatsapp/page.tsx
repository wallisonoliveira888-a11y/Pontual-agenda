import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { LANG, TEMPLATES, graph, setupVars, type NumberInfo, type TemplateInfo } from "@/lib/whatsappSetup";
import { RegisterForm, TemplatesForm, TestForm } from "./Forms";

export const dynamic = "force-dynamic";

const TEMPLATE_STATUS: Record<string, string> = {
  APPROVED: "✅ Aprovada", PENDING: "⏳ Em análise na Meta", REJECTED: "❌ Recusada", PAUSED: "⏸ Pausada", DISABLED: "❌ Desativada",
};

/** Roda sem derrubar a tela: devolve o dado ou o erro da Meta. */
async function attempt<T>(ok: boolean, run: () => Promise<T>): Promise<{ data?: T; error?: string }> {
  if (!ok) return {};
  try {
    return { data: await run() };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export default async function Page() {
  await requireAdmin();
  const v = setupVars();
  const [number, templates] = await Promise.all([
    attempt(v.token && !!v.phoneId, () => graph<NumberInfo>(`${v.phoneId}?fields=display_phone_number,verified_name,name_status,status,quality_rating`)),
    attempt(v.token && !!v.accountId, () => graph<{ data: TemplateInfo[] }>(`${v.accountId}/message_templates?fields=name,status,category,language,rejected_reason&limit=200`)),
  ]);
  const ready = v.token && v.phoneId && v.accountId;
  const connected = number.data?.status === "CONNECTED";
  const found = (name: string) => templates.data?.data.find((t) => t.name === name && t.language === LANG);

  return (
    <div className="space-y-4">
      <div>
        <Link href="/admin" className="text-sm text-slate-500 hover:text-navy">‹ Admin</Link>
        <h1 className="mt-1 text-xl font-bold text-navy">WhatsApp do Pontual</h1>
      </div>

      <section className="card space-y-2">
        <h2 className="font-semibold text-navy">1. Chaves na Vercel</h2>
        <ul className="space-y-1 text-sm">
          {([["WHATSAPP_TOKEN", v.token], ["WHATSAPP_PHONE_NUMBER_ID", v.phoneId], ["WHATSAPP_BUSINESS_ACCOUNT_ID", v.accountId]] as const).map(([name, ok]) => (
            <li key={name}>{ok ? "✅" : "⬜"} <code>{name}</code></li>
          ))}
        </ul>
        {!ready && <p className="hint">Coloque em Settings › Environment Variables e faça um Redeploy.</p>}
      </section>

      {ready && (
        <>
          <section className="card space-y-3">
            <h2 className="font-semibold text-navy">2. Número</h2>
            {number.error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">A Meta respondeu: {number.error}</p>}
            {number.data && (
              <p className="text-sm">
                {connected ? "✅" : "⬜"} <b>{number.data.display_phone_number}</b> · {number.data.verified_name}
                <span className="text-slate-500"> ({connected ? "ativado" : "ainda não ativado"})</span>
              </p>
            )}
            {number.data && !connected && <RegisterForm />}
          </section>

          <section className="card space-y-3">
            <h2 className="font-semibold text-navy">3. Mensagens</h2>
            {templates.error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">A Meta respondeu: {templates.error}</p>}
            {templates.data && (
              <>
                <ul className="space-y-1 text-sm">
                  {TEMPLATES.map((t) => {
                    const info = found(t.name);
                    return (
                      <li key={t.name}>
                        <b>{t.label}</b>: {info ? TEMPLATE_STATUS[info.status] ?? info.status : "⬜ Não cadastrada"}
                        {info?.status === "REJECTED" && info.rejected_reason && <span className="text-red-700"> ({info.rejected_reason})</span>}
                        {info && info.category !== t.category && <span className="text-amber-700"> · a Meta mudou o tipo para {info.category}, e o preço muda</span>}
                      </li>
                    );
                  })}
                </ul>
                {TEMPLATES.some((t) => !found(t.name)) && <TemplatesForm />}
              </>
            )}
          </section>

          {connected && found(TEMPLATES[1].name)?.status === "APPROVED" && (
            <section className="card space-y-3">
              <h2 className="font-semibold text-navy">4. Teste</h2>
              <TestForm />
            </section>
          )}
        </>
      )}
    </div>
  );
}
