import {
  endOfYesterday,
  startOfDaysAgo,
} from '../../../common/calendar/sao-paulo-calendar';
import type { SyncLog } from './sync-log';
import type { TimeWindow } from './sync-window';

export function coverageOf(logs: SyncLog[]): TimeWindow | null {
  return logs
    .filter((log) => log.listingComplete)
    .reduce<TimeWindow | null>(extend, null);
}

const JOB_DAYS = 7;
const MAX_CATCH_UP_DAYS = 90;

export function jobWindow(logs: SyncLog[], now: Date): TimeWindow {
  const usual = startOfDaysAgo(JOB_DAYS, now);
  const covered = coverageOf(logs);
  const from =
    covered && covered.to < usual
      ? later(covered.to, startOfDaysAgo(MAX_CATCH_UP_DAYS, now))
      : usual;
  return { from, to: endOfYesterday(now) };
}

export function isBehind(coverage: TimeWindow | null, now: Date) {
  return !!coverage && coverage.to < endOfYesterday(now);
}

export function isComplete(coverage: TimeWindow | null, from: Date, now: Date) {
  return (
    !!coverage && coverage.from <= from && coverage.to >= endOfYesterday(now)
  );
}

export function ordersToRetry(logs: SyncLog[]): string[] {
  const lastComplete = logs.map((log) => log.listingComplete).lastIndexOf(true);
  const orderSns = logs
    .slice(Math.max(lastComplete, 0))
    .flatMap((log) => log.errors)
    .flatMap((error) => error.orderSn ?? []);
  return [...new Set(orderSns)];
}

function extend(covered: TimeWindow | null, log: SyncLog): TimeWindow {
  const window = { from: log.syncedFrom, to: log.syncedTo };
  if (!covered) return window;
  if (log.trigger === 'scheduled') {
    if (window.from > covered.to) return window;
    return {
      from: earlier(window.from, covered.from),
      to: later(window.to, covered.to),
    };
  }
  if (window.from > covered.from) return covered;
  return { from: window.from, to: later(window.to, covered.to) };
}

function earlier(a: Date, b: Date) {
  return a < b ? a : b;
}

function later(a: Date, b: Date) {
  return a > b ? a : b;
}
