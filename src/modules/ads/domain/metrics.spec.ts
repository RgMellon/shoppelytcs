import { healthOf, totalsOf } from './metrics';
import type { DailyMetrics } from './performance';

const day = (rest: Partial<DailyMetrics> = {}): DailyMetrics => ({
  date: '2026-12-01',
  impressions: 0,
  clicks: 0,
  expense: 0,
  directOrders: 0,
  broadOrders: 0,
  directItems: 0,
  broadItems: 0,
  directGmv: 0,
  broadGmv: 0,
  ...rest,
});

const health = (...days: DailyMetrics[]) => healthOf(totalsOf(days));

describe('health metrics', () => {
  it('computes each ratio from the counts', () => {
    const result = health(
      day({
        impressions: 1211,
        clicks: 31,
        expense: 6.01,
        directOrders: 1,
        directGmv: 20.9,
        broadOrders: 2,
        broadGmv: 41.8,
      }),
    );

    expect(result).toMatchObject({
      ctr: 0.0256,
      costPerClick: 0.19,
      direct: {
        roas: 3.4775,
        acos: 0.2876,
        conversionRate: 0.0323,
        costPerOrder: 6.01,
      },
      broad: {
        roas: 6.9551,
        acos: 0.1438,
        conversionRate: 0.0645,
        costPerOrder: 3.01,
      },
    });
  });

  it('divides the sums, never averaging the ratios of the days', () => {
    const result = health(
      day({ clicks: 1, impressions: 2 }),
      day({ impressions: 998 }),
    );

    expect(result.ctr).toBe(0.001);
  });

  it('rounds half a cent up', () => {
    const result = health(day({ expense: 2.01, clicks: 2, directOrders: 2 }));

    expect(result.costPerClick).toBe(1.01);
    expect(result.direct.costPerOrder).toBe(1.01);
  });

  it('adds money without floating point error', () => {
    const cents = day({ expense: 0.1 });

    expect(health(cents, cents, cents).expense).toBe(0.3);
  });

  it('leaves a ratio empty, not zero, when its divisor is zero', () => {
    expect(health(day({ expense: 5 }))).toMatchObject({
      ctr: null,
      costPerClick: null,
      direct: {
        roas: 0,
        acos: null,
        conversionRate: null,
        costPerOrder: null,
      },
    });
    expect(health().direct.roas).toBeNull();
  });
});
