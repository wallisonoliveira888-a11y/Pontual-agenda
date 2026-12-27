// Regras dos lembretes (sem acesso ao banco, usadas na tela e no envio automático).

/** Opções de "quanto tempo antes" que o dono pode escolher. */
export const REMINDER_OPTIONS = [
  [30, "30 minutos antes"], [60, "1 hora antes"], [120, "2 horas antes"], [180, "3 horas antes"],
  [240, "4 horas antes"], [720, "12 horas antes"], [1440, "1 dia antes"], [2880, "2 dias antes"],
] as const;

export const RETURN_DAY_OPTIONS = [7, 10, 15, 20, 25, 30, 45, 60, 90];

export function reminderLabel(minutes: number): string {
  return REMINDER_OPTIONS.find(([v]) => v === minutes)?.[1] ?? `${minutes} minutos antes`;
}

const MIN = 60000;

/** Com menos que isso para o horário, não adianta mais lembrar. */
const TOO_LATE_MINUTES = 10;

/**
 * Qual lembrete está na hora de sair para este horário (em minutos antes), ou null.
 * Com dois lembretes (1 dia e 2 horas), vale sempre o mais próximo do horário: se o de 1 dia
 * atrasou, ele não sai junto com o de 2 horas.
 */
export function dueReminder(startsAt: string | Date, createdAt: string | Date, minutes: number[], now: Date): number | null {
  const start = new Date(startsAt).getTime();
  const left = (start - now.getTime()) / MIN;
  if (left < TOO_LATE_MINUTES) return null;
  const pick = [...minutes].sort((a, b) => a - b).find((m) => left <= m);
  if (pick === undefined) return null;
  // Marcou já dentro do prazo (ex.: 40 min antes): acabou de receber a confirmação, não precisa lembrar
  if (new Date(createdAt).getTime() > start - pick * MIN) return null;
  return pick;
}

/** De madrugada (22h às 7h) não manda nada, a não ser que o horário seja em até 1 hora. */
export function quietNow(localHour: number, minutesLeft: number): boolean {
  return (localHour >= 22 || localHour < 7) && minutesLeft > 60;
}

/** Lembrete para voltar só sai em horário comercial. */
export function returnHour(localHour: number): boolean {
  return localHour >= 9 && localHour < 19;
}

/** Automático: não procura quem sumiu há mais tempo que isto além do prazo (evita disparo em massa ao ligar). */
export const RETURN_WINDOW_DAYS = 15;
