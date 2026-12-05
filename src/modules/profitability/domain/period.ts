import {
  addDays,
  dayOf,
  startOfDay,
} from '../../../common/calendar/sao-paulo-calendar';
import type { DayRange } from './shop-data';

export const PERIOD_DAYS = { '7d': 7, '30d': 30, '90d': 90 };

export type Period = keyof typeof PERIOD_DAYS;

export function closedDays(count: number, now: Date): DayRange {
  const today = dayOf(now);
  return { from: addDays(today, -count), to: addDays(today, -1) };
}

export function daysOf({ from, to }: DayRange): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

export function isWithin(day: string, { from, to }: DayRange) {
  return day >= from && day <= to;
}

export function instantsOf({ from, to }: DayRange) {
  return {
    from: startOfDay(from),
    to: new Date(startOfDay(addDays(to, 1)).getTime() - 1),
  };
}
