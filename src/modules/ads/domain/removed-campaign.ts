import { DAY_MS, dayOf } from '../../../common/calendar/sao-paulo-calendar';
import type { Campaign } from './campaign';
import type { DayWindow } from './day-window';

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
): DayWindow | null {
  if (!campaign.lastListedAt || !campaign.unlistedAt) return null;
  const lastListed = dayOf(campaign.lastListedAt);
  const gone = dayOf(campaign.unlistedAt);
  const from = lastListed > window.from ? lastListed : window.from;
  const to = gone < window.to ? gone : window.to;
  return from <= to ? { from, to } : null;
}
