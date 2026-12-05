import { addDays, dayOf } from '../../../common/calendar/sao-paulo-calendar';
import { coveredDays } from './coverage';
import { lastDays, type DayWindow } from './day-window';
import type { SyncLog } from './sync-log';

const JOB_DAYS = 8;
const OLDEST_DAYS_AGO = 179;

export function jobWindow(logs: SyncLog[], now: Date): DayWindow {
  const today = dayOf(now);
  return {
    from: reachingBack(logs, addDays(today, -JOB_DAYS), now),
    to: addDays(today, -1),
  };
}

export function manualWindow(
  logs: SyncLog[],
  days: number,
  now: Date,
): DayWindow {
  const asked = lastDays(days, now);
  return { from: reachingBack(logs, asked.from, now), to: asked.to };
}

function reachingBack(logs: SyncLog[], from: string, now: Date) {
  const covered = coveredDays(logs);
  const first = [...covered].sort()[0];
  if (!first) return from;
  const oldest = addDays(dayOf(now), -OLDEST_DAYS_AGO);
  const afterFirst = addDays(first, 1);
  let day = afterFirst > oldest ? afterFirst : oldest;
  while (day < from && covered.has(day)) day = addDays(day, 1);
  return day < from ? day : from;
}
