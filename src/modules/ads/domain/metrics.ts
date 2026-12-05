import { AMOUNTS, COUNTS, type DailyMetrics, type Metric } from './performance';

export type Totals = Record<Metric, number>;

export interface Results {
  orders: number;
  gmv: number;
  roas: number | null;
  acos: number | null;
  conversionRate: number | null;
  costPerOrder: number | null;
}

export interface Health {
  impressions: number;
  clicks: number;
  ctr: number | null;
  expense: number;
  costPerClick: number | null;
  direct: Results;
  broad: Results;
}

export function totalsOf(days: DailyMetrics[]): Totals {
  const totals = {} as Totals;
  for (const metric of COUNTS) {
    totals[metric] = days.reduce((sum, day) => sum + day[metric], 0);
  }
  for (const metric of AMOUNTS) {
    totals[metric] =
      days.reduce((sum, day) => sum + Math.round(day[metric] * 100), 0) / 100;
  }
  return totals;
}

export function healthOf(totals: Totals): Health {
  const { impressions, clicks, expense } = totals;
  const results = (orders: number, gmv: number): Results => ({
    orders,
    gmv,
    roas: ratio(gmv, expense),
    acos: ratio(expense, gmv),
    conversionRate: ratio(orders, clicks),
    costPerOrder: money(expense, orders),
  });
  return {
    impressions,
    clicks,
    ctr: ratio(clicks, impressions),
    expense,
    costPerClick: money(expense, clicks),
    direct: results(totals.directOrders, totals.directGmv),
    broad: results(totals.broadOrders, totals.broadGmv),
  };
}

function ratio(value: number, divisor: number) {
  return rounded(value, divisor, 10_000);
}

function money(value: number, divisor: number) {
  return rounded(value, divisor, 100);
}

function hundredths(value: number) {
  return BigInt(Math.round(value * 100));
}

function rounded(value: number, divisor: number, scale: number) {
  if (!divisor) return null;
  const dividend = hundredths(value);
  const whole = hundredths(divisor);
  const halfUp = (2n * dividend * BigInt(scale) + whole) / (2n * whole);
  return Number(halfUp) / scale;
}
