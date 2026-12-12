"use server";

import { createClient } from "@/lib/supabase/server";

export type ReviewState = { error?: string; done?: { rating: number; googleUrl: string | null } } | undefined;

export async function sendReview(_: ReviewState, formData: FormData): Promise<ReviewState> {
  const token = String(formData.get("token") ?? "");
  const rating = Number.parseInt(String(formData.get("rating") ?? ""), 10);
  const comment = String(formData.get("comment") ?? "").slice(0, 500);
  if (!/^[0-9a-f-]{36}$/i.test(token)) return { error: "Link inválido." };
  if (!(rating >= 1 && rating <= 5)) return { error: "Toque nas estrelas para dar sua nota." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_review", { p_token: token, p_rating: rating, p_comment: comment });
  if (error) return { error: error.message };
  return { done: { rating, googleUrl: (data as { google_url: string | null } | null)?.google_url ?? null } };
}
