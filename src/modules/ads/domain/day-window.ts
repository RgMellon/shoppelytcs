import { addDays, dayOf } from '../../../common/calendar/sao-paulo-calendar';

export interface DayWindow {
  from: string;
  to: string;
}

const MAX_WINDOW_DAYS = 30;

export function lastDays(count: number, now: Date): DayWindow {
  const today = dayOf(now);
  return { from: addDays(today, 1 - count), to: today };
}

export function splitDays({ from, to }: DayWindow): DayWindow[] {
  const windows: DayWindow[] = [];
  for (let start = from; start <= to; start = addDays(start, MAX_WINDOW_DAYS)) {
    const end = addDays(start, MAX_WINDOW_DAYS - 1);
    windows.push({ from: start, to: end < to ? end : to });
  }
  return windows;
}

export function daysIn({ from, to }: DayWindow): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}
