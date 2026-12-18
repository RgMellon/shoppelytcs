import { product, variant } from '../../../../test/support/profitability-data';
import { productProfit } from './profit';
import { unitFeeCents } from './shopee-fee';
import { simulateUnit } from './unit-simulation';

const sim = (
  price: number,
  unitCost: number,
  packagingCost = 0,
  targetMarginPct = 20,
) => simulateUnit({ price, unitCost, packagingCost, targetMarginPct });

describe('unit simulation', () => {
  it('computes fee, profit, margin and both ROAS (criterion 1)', () => {
    expect(sim(100, 30, 5)).toMatchObject({
      fee: 34,
      profitPerSale: 31,
      marginPct: 0.31,
      breakEvenRoas: 3.2258,
      targetMarginPct: 20,
      targetRoas: 9.0909,
      sellsAtLoss: false,
    });
  });

  it.each([
    [80, 20, 27.2, 32.8],
    [79.99, 20, 20.5, 39.49],
  ])('uses the fee tier of R$ %s (criterion 2)', (price, cost, fee, profit) => {
    expect(sim(price, cost)).toMatchObject({ fee, profitPerSale: profit });
  });

  it.each([
    [50, 40, -4.5],
    [50, 35.5, 0],
  ])(
    'flags a loss and hides the ROAS at cost %s (criterion 3)',
    (price, cost, profit) => {
      expect(sim(price, cost)).toMatchObject({
        profitPerSale: profit,
        sellsAtLoss: true,
        breakEvenRoas: null,
        targetRoas: null,
      });
    },
  );

  it.each([
    [31, null],
    [40, null],
    [30, 100],
  ])(
    'with target margin %s the target ROAS is %s (criterion 4)',
    (target, roas) => {
      expect(sim(100, 30, 5, target)).toMatchObject({
        breakEvenRoas: 3.2258,
        targetRoas: roas,
      });
    },
  );

  it('finds the lowest price that reaches the target margin (criterion 5)', () => {
    expect(sim(100, 30, 5).minPrice).toBe(65.84);
    expect(sim(100, 55, 5).minPrice).toBe(121.22);
  });

  it.each([
    [30, 5, 20],
    [55, 5, 20],
    [10, 0, 35],
    [2, 1, 0],
  ])(
    'minPrice for cost %s + %s at %s%% passes and a cent less fails',
    (unitCost, packagingCost, target) => {
      const minPrice = sim(100, unitCost, packagingCost, target).minPrice!;
      const cost = Math.round((unitCost + packagingCost) * 100);
      const meets = (price: number) => {
        const profit = price - unitFeeCents(price) - cost;
        return profit > 0 && profit * 100 >= target * price;
      };
      const cents = Math.round(minPrice * 100);
      expect(meets(cents)).toBe(true);
      expect(meets(cents - 1)).toBe(false);
    },
  );

  it('needs a profit above zero even at a target margin of 0', () => {
    const result = sim(100, 0, 0, 0);

    expect(result.minPrice).toBe(5.64);
    expect(sim(result.minPrice!, 0, 0, 0).sellsAtLoss).toBe(false);
    expect(sim(5.63, 0, 0, 0).sellsAtLoss).toBe(true);
  });

  it('has no minimum price when no tier can reach the target margin', () => {
    expect(sim(100, 30, 5, 90).minPrice).toBeNull();
  });

  it('agrees with productProfit for one sale at the same numbers (criterion 7)', () => {
    const price = 100;
    const feeCents = unitFeeCents(price * 100);
    const profit = productProfit(
      '100',
      'Vaso',
      product({
        variants: [variant({ cost: { unitCost: 30, packagingCost: 5 } })],
      }),
      [
        {
          modelId: '11',
          name: 'Azul',
          units: 1,
          revenueCents: price * 100,
          freeUnits: 0,
          feeCents,
        },
      ],
      {
        expenseCents: 0,
        directGmvCents: 0,
        directOrders: 0,
        impressions: 0,
        clicks: 0,
      },
    );
    const simulated = sim(price, 30, 5);
    expect(simulated.breakEvenRoas).toBe(profit.breakEvenRoas);
    expect(simulated.fee).toBe(profit.shopeeFee);
  });
});
