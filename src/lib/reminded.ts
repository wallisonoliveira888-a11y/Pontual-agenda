import type { SupabaseClient } from "@supabase/supabase-js";

/** Horários que já foram lembrados (pelo botão ou automático). */
export async function remindedAppointments(supabase: SupabaseClient, enabled: boolean | undefined, ids: string[]): Promise<Set<string>> {
  if (!enabled || !ids.length) return new Set();
  const { data } = await supabase.from("reminders").select("appointment_id").in("appointment_id", ids).neq("status", "failed")
    .returns<{ appointment_id: string }[]>();
  return new Set((data ?? []).map((r) => r.appointment_id));
}
