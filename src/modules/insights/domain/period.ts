import { addDays, dayOf } from '../../../common/calendar/sao-paulo-calendar';

export const DEFAULT_DAYS = 7;
export const MAX_DAYS = 90;

export interface Period {
  from: string;
  to: string;
}

export function defaultPeriod(now: Date): Period {
  const today = dayOf(now);
  return { from: addDays(today, -DEFAULT_DAYS), to: addDays(today, -1) };
}

export function periodOf(from: unknown, to: unknown, now: Date): Period | null {
  if (!isDay(from) || !isDay(to)) return null;
  if (from > to || to >= dayOf(now)) return null;
  if (addDays(from, MAX_DAYS - 1) < to) return null;
  return { from, to };
}

export function daysOf({ from, to }: Period) {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

export function lengthOf({ from, to }: Period) {
  return (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
}

function isDay(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value)
  );
}
