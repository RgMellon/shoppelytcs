import { lastDays, type DayWindow } from './day-window';

export const PERIOD_DAYS = { today: 1, '7d': 7, '30d': 30, '90d': 90 };

export type Period = keyof typeof PERIOD_DAYS;

export function periodWindow(period: Period, now: Date): DayWindow {
  return lastDays(PERIOD_DAYS[period], now);
}
