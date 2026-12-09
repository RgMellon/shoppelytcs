import {
  campaign,
  adDay,
  dayBack,
  product,
  sale,
  shop,
  variant,
} from '../../../../test/support/profitability-data';
import { salesAndProfit, splitByUnits } from './product-figures';

const WEEK = { from: dayBack(7), to: dayBack(1) };

describe('splitByUnits', () => {
  it('splits cents by units and adds up to the total', () => {
    expect(splitByUnits(5001, [3, 1])).toEqual([3751, 1250]);
    expect(splitByUnits(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(splitByUnits(100, [0, 4])).toEqual([0, 100]);
    expect(splitByUnits(100, [0, 0])).toEqual([0, 0]);
  });
});

describe('salesAndProfit', () => {
  const two = product({
    variants: [variant(), variant({ modelId: '12', name: 'Verde' })],
  });
  const items = [
    sale({ quantity: 3 }),
    sale({ modelId: '12', quantity: 1, price: 90 }),
  ];

  it('shares the product ads between variants and keeps the shop total', () => {
    const figures = salesAndProfit(
      shop({
        products: [two],
        items,
        campaigns: [
          campaign({ days: [adDay(2, { expense: 40 })] }),
          campaign({
            campaignId: '2',
            itemIds: ['999'],
            days: [adDay(2, { expense: 25 })],
          }),
        ],
      }),
      two,
      WEEK,
    );

    expect(figures).toMatchObject({
      complete: true,
      shopAds: 65,
      productAds: 40,
      variants: [
        {
          units: 3,
          revenue: 150,
          fee: 43.5,
          feeTiers: [{ percent: 20, fixed: 4.5 }],
          productionCost: 22.5,
          ads: 30,
          profit: 54,
          marginPct: 36,
        },
        {
          units: 1,
          revenue: 90,
          fee: 28.6,
          feeTiers: [{ percent: 14, fixed: 16 }],
          ads: 10,
          profit: 43.9,
          marginPct: 48.8,
        },
      ],
      total: { units: 4, revenue: 240, profit: 97.9, marginPct: 40.8 },
    });
  });

  it('leaves the ads unshared when nothing was sold', () => {
    const figures = salesAndProfit(shop({ items: [] }), product(), WEEK);

    expect(figures).toMatchObject({
      adsWithoutSales: true,
      variants: [{ ads: 0 }],
      total: { ads: 80, profit: -80, marginPct: null },
    });
  });

  it('has no profit without cost and says why', () => {
    const bare = product({ variants: [variant({ cost: null })] });

    expect(
      salesAndProfit(shop({ products: [bare] }), bare, WEEK),
    ).toMatchObject({
      complete: false,
      reasons: ['missing_cost'],
      total: { profit: null, marginPct: null },
    });
  });

  it('marks a period that was not synced since its first day', () => {
    const month = { from: dayBack(30), to: dayBack(1) };

    expect(
      salesAndProfit(shop({ coveredBack: 29 }), product(), month),
    ).toMatchObject({
      complete: false,
      reasons: ['orders_not_synced', 'ads_not_synced'],
    });
    expect(
      salesAndProfit(shop({ coveredBack: 30 }), product(), month),
    ).toMatchObject({ complete: true });
  });
});
