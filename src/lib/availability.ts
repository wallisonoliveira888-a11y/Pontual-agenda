import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PUBLIC_PROFESSIONAL_COLUMNS, type Business, type Busy, type Combo, type Professional, type Service } from "./types";
import { addDays, localToDate } from "./time";
import { computeSlots, summarize, type Slot } from "./slots";

/** Horários livres de um dia para os serviços escolhidos. */
export async function availableSlots(
  supabase: SupabaseClient,
  business: Business,
  opts: { date: string; serviceIds: string[]; professionalId: string | null; ignoreAdvanceRules?: boolean },
): Promise<{ slots: Slot[]; duration: number }> {
  const [{ data: services }, { data: combos }, { data: professionals }] = await Promise.all([
    supabase.from("services").select("*").eq("business_id", business.id).eq("active", true).returns<Service[]>(),
    supabase.from("combos").select("*, combo_services(service_id)").eq("business_id", business.id).eq("active", true).returns<Combo[]>(),
    supabase.from("professionals").select(PUBLIC_PROFESSIONAL_COLUMNS).eq("business_id", business.id).eq("active", true).order("sort").returns<Professional[]>(),
  ]);
  const selected = (services ?? []).filter((s) => opts.serviceIds.includes(s.id));
  if (selected.length === 0) return { slots: [], duration: 0 };
  const { duration } = summarize(selected, combos ?? []);

  const from = localToDate(opts.date, "00:00", business.timezone).toISOString();
  const to = localToDate(addDays(opts.date, 1), "00:00", business.timezone).toISOString();
  const { data: busy } = await supabase.rpc("public_busy", { p_slug: business.slug, p_from: from, p_to: to });

  const profs = (professionals ?? []).filter((p) => !opts.professionalId || p.id === opts.professionalId);
  const rules = opts.ignoreAdvanceRules
    ? { ...business, min_advance_minutes: 0, max_advance_days: 365 }
    : business;
  const slots = computeSlots({ business: rules, professionals: profs, busy: (busy ?? []) as Busy[], date: opts.date, duration });
  return { slots, duration };
}
