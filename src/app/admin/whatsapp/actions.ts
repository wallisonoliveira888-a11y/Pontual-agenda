"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { LANG, TEMPLATES, graph, setupVars, type TemplateInfo } from "@/lib/whatsappSetup";
import { toWhatsappNumber } from "@/lib/whatsapp";

export type SetupState = { ok?: string; error?: string } | undefined;

const fail = (e: unknown): SetupState => ({ error: `A Meta respondeu: ${(e as Error).message}` });

/** Ativa o número na API (a Meta só deixa fazer isso por aqui, não pelo painel dela). */
export async function registerNumber(_: SetupState, formData: FormData): Promise<SetupState> {
  await requireAdmin();
  const { token, phoneId } = setupVars();
  const pin = String(formData.get("pin") ?? "").trim();
  if (!token || !phoneId) return { error: "Faltam as chaves na Vercel." };
  if (!/^\d{6}$/.test(pin)) return { error: "O PIN precisa ter 6 números." };
  try {
    await graph(`${phoneId}/register`, { messaging_product: "whatsapp", pin });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin/whatsapp");
  return { ok: "Número ativado. Guarde o PIN: ele é pedido se precisar ativar de novo." };
}

/** Cadastra os modelos que ainda não existem. */
export async function createTemplates(): Promise<SetupState> {
  await requireAdmin();
  const { token, accountId } = setupVars();
  if (!token || !accountId) return { error: "Faltam as chaves na Vercel." };
  const problems: string[] = [];
  let created = 0;
  try {
    const { data } = await graph<{ data: TemplateInfo[] }>(`${accountId}/message_templates?fields=name,status,language&limit=200`);
    for (const t of TEMPLATES) {
      if (data.some((x) => x.name === t.name && x.language === LANG)) continue;
      try {
        await graph(`${accountId}/message_templates`, {
          name: t.name, language: LANG, category: t.category,
          components: [{ type: "BODY", text: t.text, example: { body_text: [t.sample] } }],
        });
        created++;
      } catch (e) {
        problems.push(`${t.label}: ${(e as Error).message}`);
      }
    }
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin/whatsapp");
  if (problems.length) return { error: `A Meta respondeu: ${problems.join(" | ")}` };
  return { ok: created ? `${created} ${created === 1 ? "mensagem enviada" : "mensagens enviadas"} para aprovação da Meta.` : "As mensagens já estavam cadastradas." };
}

/** Manda o lembrete de exemplo para um número, para conferir no celular. */
export async function sendTest(_: SetupState, formData: FormData): Promise<SetupState> {
  await requireAdmin();
  const { token, phoneId } = setupVars();
  if (!token || !phoneId) return { error: "Faltam as chaves na Vercel." };
  const to = toWhatsappNumber(String(formData.get("phone") ?? ""));
  if (!to) return { error: "Informe o celular com DDD." };
  const t = TEMPLATES[1];
  try {
    await graph(`${phoneId}/messages`, {
      messaging_product: "whatsapp", to, type: "template",
      template: { name: t.name, language: { code: LANG }, components: [{ type: "body", parameters: t.sample.map((text) => ({ type: "text", text })) }] },
    });
  } catch (e) {
    return fail(e);
  }
  return { ok: "A Meta aceitou o envio. Confira se a mensagem chegou no celular em até 1 minuto." };
}
