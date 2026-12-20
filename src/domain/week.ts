import type { IsoDate, Timestamp } from './model';

/** Strefa, w której liczymy tydzień planu (użytkownik gotuje w Polsce). */
export const PLAN_TIME_ZONE = 'Europe/Warsaw';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

/** Data kalendarzowa w strefie `timeZone` dla danej chwili. */
export function calendarDate(instant: Timestamp, timeZone: string = PLAN_TIME_ZONE): IsoDate {
  // en-CA formatuje jako YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}

export function isIsoDate(value: string): value is IsoDate {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y ?? 0, (m ?? 0) - 1, d ?? 0));
  return toIso(date) === value;
}

/** Dni dodawane na dacie kalendarzowej (UTC, bez godzin) — odporne na zmianę czasu. */
export function addDays(date: IsoDate, days: number): IsoDate {
  return toIso(new Date(parseIso(date) + days * DAY_MS));
}

export const addWeeks = (date: IsoDate, weeks: number): IsoDate => addDays(date, weeks * 7);

/** Poniedziałek tygodnia, do którego należy data kalendarzowa. */
export function mondayOf(date: IsoDate): IsoDate {
  const weekday = new Date(parseIso(date)).getUTCDay(); // 0 = niedziela
  return addDays(date, -((weekday + 6) % 7));
}

/** Poniedziałek bieżącego tygodnia w strefie Europe/Warsaw dla danej chwili. */
export function weekStart(instant: Timestamp, timeZone: string = PLAN_TIME_ZONE): IsoDate {
  return mondayOf(calendarDate(instant, timeZone));
}

/** Niedziela kończąca tydzień rozpoczęty w `start`. */
export const weekEnd = (start: IsoDate): IsoDate => addDays(start, 6);

function parseIso(date: IsoDate): number {
  const match = ISO_DATE.exec(date);
  if (!match) throw new RangeError(`Niepoprawna data: ${date}`);
  const [, y, m, d] = match.map(Number);
  return Date.UTC(y ?? 0, (m ?? 0) - 1, d ?? 0);
}

function toIso(date: Date): IsoDate {
  return date.toISOString().slice(0, 10);
}
