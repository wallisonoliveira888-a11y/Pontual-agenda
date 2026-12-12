import { addDays, dayLabel, longDayLabel, weekday } from "./time";

export type Period = "dia" | "semana" | "mes";

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export function monthShift(date: string, n: number) {
  const [y, m] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10);
}

/** Intervalo [from, to) de um dia, semana (segunda a domingo) ou mês, com título e navegação. */
export function periodRange(day: string, period: Period, today: string) {
  if (period === "semana") {
    const from = addDays(day, -((weekday(day) + 6) % 7));
    return { from, to: addDays(from, 7), title: `Semana de ${dayLabel(from)} a ${dayLabel(addDays(from, 6))}`, prev: addDays(from, -7), next: addDays(from, 7) };
  }
  if (period === "mes") {
    const from = day.slice(0, 8) + "01";
    const to = monthShift(from, 1);
    return { from, to, title: `${MONTHS[Number(day.slice(5, 7)) - 1]} de ${day.slice(0, 4)}`, prev: monthShift(from, -1), next: to };
  }
  return { from: day, to: addDays(day, 1), title: day === today ? "Hoje" : longDayLabel(day), prev: addDays(day, -1), next: addDays(day, 1) };
}

export function readPeriod(sp: Record<string, string | string[] | undefined>, today: string, fallback: Period = "dia") {
  const day = typeof sp.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : today;
  const period: Period = sp.p === "dia" || sp.p === "semana" || sp.p === "mes" ? sp.p : fallback;
  return { day, period };
}
