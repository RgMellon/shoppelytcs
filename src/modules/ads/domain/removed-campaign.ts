import {
  addDays,
  DAY_MS,
  dayOf,
} from '../../../common/calendar/sao-paulo-calendar';
import type { Campaign } from './campaign';
import { daysIn, type DayWindow } from './day-window';

const STILL_REQUESTED_DAYS = 8;

export function isStillRequested(campaign: Campaign, now: Date) {
  return (
    !!campaign.lastListedAt &&
    now.getTime() - campaign.lastListedAt.getTime() <=
      STILL_REQUESTED_DAYS * DAY_MS
  );
}

export function daysAtRisk(
  campaign: Campaign,
  window: DayWindow,
  alreadyRead: Set<string> = new Set(),
): DayWindow[] {
  if (!campaign.unlistedAt) return [];
  const gone = dayOf(campaign.unlistedAt);
  const to = gone < window.to ? gone : window.to;
  const stretches: DayWindow[] = [];
  for (const day of daysIn({ from: window.from, to })) {
    if (alreadyRead.has(day)) continue;
    const last = stretches.at(-1);
    if (last && addDays(last.to, 1) === day) last.to = day;
    else stretches.push({ from: day, to: day });
  }
  return stretches;
}
