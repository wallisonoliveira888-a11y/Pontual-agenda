"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { termsMetadata } from "@/lib/legal";

export type FormState = { error?: string; message?: string } | undefined;

async function siteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}

function translate(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "E-mail ou senha incorretos.";
  if (m.includes("email not confirmed")) return "Confirme seu e-mail antes de entrar (veja sua caixa de entrada).";
  if (m.includes("already registered")) return "Esse e-mail já tem conta. Use a opção Entrar.";
  if (m.includes("password should be")) return "A senha precisa ter pelo menos 6 caracteres.";
  if (m.includes("rate limit")) return "Muitas tentativas. Aguarde alguns minutos e tente de novo.";
  if (m.includes("same password")) return "A nova senha precisa ser diferente da anterior.";
  return message;
}

export async function signIn(_: FormState, formData: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
  });
  if (error) return { error: translate(error.message) };
  redirect("/painel");
}

export async function signUp(_: FormState, formData: FormData): Promise<FormState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (name.length < 2) return { error: "Informe seu nome." };
  if (password.length < 6) return { error: "A senha precisa ter pelo menos 6 caracteres." };
  if (formData.get("terms") !== "1") return { error: "Para criar a conta, aceite os Termos de Uso e a Política de Privacidade." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    // Guarda a data e a versão dos Termos aceitos junto com a conta
    options: { data: { name, ...termsMetadata() }, emailRedirectTo: `${await siteUrl()}/auth/callback?next=/painel` },
  });
  if (error) return { error: translate(error.message) };
  if (data.session) redirect("/painel");
  return { message: "Pronto! Enviamos um link de confirmação para o seu e-mail. Clique nele para entrar." };
}

export async function forgotPassword(_: FormState, formData: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(String(formData.get("email") ?? "").trim(), {
    redirectTo: `${await siteUrl()}/auth/callback?next=/nova-senha`,
  });
  if (error) return { error: translate(error.message) };
  return { message: "Se esse e-mail tiver conta, você vai receber um link para criar uma nova senha." };
}

export async function updatePassword(_: FormState, formData: FormData): Promise<FormState> {
  const password = String(formData.get("password") ?? "");
  if (password.length < 6) return { error: "A senha precisa ter pelo menos 6 caracteres." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: translate(error.message) };
  redirect("/painel");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/entrar");
}

/** Dono que já tinha conta (ou com Termos atualizados) aceita a versão atual. */
export async function acceptTerms(_: FormState, formData: FormData): Promise<FormState> {
  if (formData.get("terms") !== "1") return { error: "Marque a caixa para continuar." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ data: termsMetadata() });
  if (error) return { error: translate(error.message) };
  // Renova o login para o painel já enxergar o aceite
  await supabase.auth.refreshSession();
  redirect("/painel");
}
