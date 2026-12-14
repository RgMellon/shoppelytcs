import {
  campaign,
  adDay,
  dayBack,
  product,
  sale,
  shop,
  variant,
} from '../../../../test/support/profitability-data';
import {
  adsPerformance,
  salesAndProfit,
  sellingPrices,
  splitByUnits,
  unitMargin,
} from './product-figures';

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

describe('unitMargin', () => {
  it('takes the tier fee and the unit cost off the current price', () => {
    const listed = product({
      variants: [
        variant(),
        variant({ modelId: '12', price: 90 }),
        variant({ modelId: '13', price: null }),
        variant({ modelId: '14', isActive: false }),
      ],
    });

    expect(unitMargin(listed)).toMatchObject({
      complete: false,
      reasons: ['missing_price'],
      variants: [
        { price: 50, fee: 14.5, unitCost: 7.5, margin: 28 },
        { price: 90, fee: 28.6, margin: 53.9 },
        { price: null, fee: null, margin: null },
      ],
    });
    expect(unitMargin(listed).variants).toHaveLength(3);
  });
});

describe('adsPerformance', () => {
  it('computes the ads ratios and the sales needed without ads', () => {
    expect(adsPerformance(shop(), product(), WEEK)).toMatchObject({
      complete: true,
      expense: 80,
      directOrders: 2,
      directSales: 160,
      roas: 2,
      breakEvenRoas: 1.7857,
      costPerDirectOrder: 40,
      salesNeededWithoutAds: 8,
      days: [{ date: dayBack(2), expense: 80, directOrders: 2 }],
      stock: [{ name: 'Azul', stock: 5 }],
    });
  });

  it('adds impressions and clicks of the campaigns that spend for the product', () => {
    const data = shop({
      campaigns: [
        campaign({
          days: [
            adDay(2, { impressions: 300, clicks: 4 }),
            adDay(3, { impressions: 200, clicks: 6 }),
            adDay(9, { impressions: 5000, clicks: 90 }),
          ],
        }),
        campaign({
          campaignId: '2',
          itemIds: ['100', '200'],
          days: [adDay(2, { impressions: 7000, clicks: 70 })],
        }),
        campaign({
          campaignId: '3',
          itemIds: ['200'],
          days: [adDay(2, { impressions: 8000, clicks: 80 })],
        }),
      ],
    });

    expect(adsPerformance(data, product(), WEEK)).toMatchObject({
      impressions: 500,
      clicks: 10,
    });
  });

  it.each([
    ['nothing sold', shop({ items: [] })],
    [
      'the product lost money',
      shop({ campaigns: [campaign({ days: [adDay(2, { expense: 900 })] })] }),
    ],
    ['each sale loses money', shop({ items: [sale({ price: 5 })] })],
  ])('needs no count of sales when %s', (_, data) => {
    expect(
      adsPerformance(data, product(), WEEK).salesNeededWithoutAds,
    ).toBeNull();
  });
});

describe('sellingPrices', () => {
  it('groups by variant, price and promotion', () => {
    const items = [
      sale({ quantity: 2, price: 40, promotionType: 'flash_sale' }),
      sale({ quantity: 1, price: 40, promotionType: 'flash_sale' }),
      sale({ quantity: 1, price: 45 }),
      sale({ quantity: 1, price: 0 }),
      sale({ itemId: '999', price: 10 }),
    ];

    expect(sellingPrices(shop({ items }), product(), WEEK).variants).toEqual([
      {
        name: 'Azul',
        prices: [
          { price: 40, originalPrice: 60, promotion: 'flash_sale', units: 3 },
          { price: 45, originalPrice: 60, promotion: null, units: 1 },
        ],
      },
    ]);
  });
});
