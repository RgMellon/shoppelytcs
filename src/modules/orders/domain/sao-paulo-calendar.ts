import { DAY_MS } from './sync-window';

export const TIME_ZONE = 'America/Sao_Paulo';

const CLOCK = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

export function dayOf(date: Date): string {
  const { year, month, day } = clock(date);
  return `${year}-${month}-${day}`;
}

export function addDays(day: string, count: number): string {
  return new Date(utcMidnight(day) + count * DAY_MS).toISOString().slice(0, 10);
}

export function startOfDay(day: string): Date {
  const midnight = utcMidnight(day);
  const guess = midnight - offsetAt(midnight);
  return new Date(midnight - offsetAt(guess));
}

export function startOfDaysAgo(count: number, now: Date): Date {
  return startOfDay(addDays(dayOf(now), -count));
}

export function endOfYesterday(now: Date): Date {
  return new Date(startOfDaysAgo(0, now).getTime() - 1000);
}

function utcMidnight(day: string) {
  return Date.parse(`${day}T00:00:00Z`);
}

function offsetAt(time: number) {
  const { year, month, day, hour, minute, second } = clock(new Date(time));
  const local = Date.parse(
    `${year}-${month}-${day}T${hour}:${minute}:${second}Z`,
  );
  return local - Math.floor(time / 1000) * 1000;
}

function clock(date: Date) {
  return Object.fromEntries(
    CLOCK.formatToParts(date).map((part) => [part.type, part.value]),
  );
}
