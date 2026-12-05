import { daysIn, type DayWindow } from './day-window';

export const COUNTS = [
  'impressions',
  'clicks',
  'directOrders',
  'broadOrders',
  'directItems',
  'broadItems',
] as const;

export const AMOUNTS = ['expense', 'directGmv', 'broadGmv'] as const;

export type Metric = (typeof COUNTS)[number] | (typeof AMOUNTS)[number];

export type DailyMetrics = { date: string } & Record<Metric, number>;

export type DraftDay = { date: string | null } & Record<Metric, number | null>;

const MAX_COUNT = 2_147_483_647;
const MAX_AMOUNT = 9_999_999_999.99;

export function readWindow(
  rows: DraftDay[] | undefined,
  window: DayWindow,
): DailyMetrics[] | null {
  const expected = new Set(daysIn(window));
  if (!rows || rows.length !== expected.size) return null;
  const days: DailyMetrics[] = [];
  for (const row of rows) {
    if (!row.date || !expected.delete(row.date) || !isReadable(row)) {
      return null;
    }
    days.push(row);
  }
  return days;
}

function isReadable(row: DraftDay): row is DailyMetrics {
  return (
    COUNTS.every((metric) => isCount(row[metric])) &&
    AMOUNTS.every((metric) => isAmount(row[metric]))
  );
}

function isCount(value: number | null) {
  return (
    value !== null &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= MAX_COUNT
  );
}

function isAmount(value: number | null) {
  return value !== null && value >= 0 && value <= MAX_AMOUNT;
}
