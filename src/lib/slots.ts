import type { Business, Busy, Combo, Professional, Service } from "./types";
import { hhmm, localToDate, minutesOf, weekday } from "./time";

/** Mesma regra do banco: se houver combo com exatamente esses serviços, vale o tempo/preço do combo. */
export function summarize(selected: Service[], combos: Combo[]) {
  const ids = [...new Set(selected.map((s) => s.id))].sort();
  const label = [...selected]
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))
    .map((s) => s.name)
    .join(" + ");
  const combo = combos.find((c) => {
    if (!c.active) return false;
    const cids = c.combo_services.map((x) => x.service_id).sort();
    return cids.length === ids.length && cids.every((id, i) => id === ids[i]);
  });
  if (combo) return { duration: combo.duration_min, price: combo.price_cents, label, combo };
  const duration = selected.reduce((t, s) => t + s.duration_min, 0);
  const price = selected.every((s) => s.price_cents !== null)
    ? selected.reduce((t, s) => t + (s.price_cents ?? 0), 0)
    : null;
  return { duration, price, label, combo: null };
}

export type Slot = { time: string; professionalIds: string[] };

export function computeSlots(opts: {
  business: Pick<Business, "timezone" | "min_advance_minutes" | "max_advance_days" | "slot_step_minutes">;
  professionals: Professional[];
  busy: Busy[];
  date: string;
  duration: number;
  now?: Date;
}): Slot[] {
  const { business, professionals, busy, date, duration } = opts;
  const now = opts.now ?? new Date();
  const earliest = now.getTime() + business.min_advance_minutes * 60000;
  const latest = now.getTime() + business.max_advance_days * 86400000;
  const step = business.slot_step_minutes;
  const dow = String(weekday(date));
  const byTime = new Map<string, string[]>();

  for (const prof of professionals) {
    const day = prof.schedule?.[dow];
    if (!day?.open || !day.start || !day.end) continue;
    const open = minutesOf(day.start);
    const close = minutesOf(day.end);
    const bs = day.break_start ? minutesOf(day.break_start) : null;
    const be = day.break_end ? minutesOf(day.break_end) : null;
    const profBusy = busy
      .filter((b) => b.professional_id === prof.id)
      .map((b) => [new Date(b.starts_at).getTime(), new Date(b.ends_at).getTime()]);

    for (let t = open; t + duration <= close; t += step) {
      if (bs !== null && be !== null && t < be && t + duration > bs) continue;
      const start = localToDate(date, hhmm(t), business.timezone).getTime();
      if (start < earliest || start > latest) continue;
      const end = start + duration * 60000;
      if (profBusy.some(([s, e]) => s < end && e > start)) continue;
      const key = hhmm(t);
      byTime.set(key, [...(byTime.get(key) ?? []), prof.id]);
    }
  }

  return [...byTime.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([time, professionalIds]) => ({ time, professionalIds }));
}
