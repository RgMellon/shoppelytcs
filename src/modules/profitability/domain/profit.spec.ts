import {
  adDay,
  campaign,
  COST,
  noonBack,
  NOW,
  product,
  sale,
  shop,
  variant,
} from '../../../../test/support/profitability-data';
import { analyze, findProduct } from './analysis';
import type { ShopData } from './shop-data';

const only = (data: ShopData) => findProduct(data, '100', '30d', NOW).product!;

describe('product profit', () => {
  it('computes revenue, costs, fee, ads, profit and margin', () => {
    expect(only(shop())).toMatchObject({
      status: 'healthy',
      units: 10,
      revenue: 500,
      productionCost: 75,
      shopeeFee: 145,
      adsExpense: 80,
      netProfit: 200,
      marginPct: 0.4,
      roas: 2,
      breakEvenRoas: 1.7857,
      complete: true,
      variants: [
        {
          modelId: '11',
          contributionProfit: 280,
          contributionMarginPct: 0.56,
          breakEvenRoas: 1.7857,
        },
      ],
    });
  });

  it('uses closed days: today and the day before the period stay out', () => {
    const data = shop({
      items: [
        sale({ quantity: 1, soldAt: noonBack(0) }),
        sale({ quantity: 2, soldAt: noonBack(7) }),
        sale({ quantity: 4, soldAt: noonBack(8) }),
      ],
      campaigns: [
        campaign({ days: [adDay(0), adDay(7, { expense: 3 }), adDay(8)] }),
      ],
    });

    const { window, product: found } = findProduct(data, '100', '7d', NOW);

    expect(window).toEqual({ from: '2026-11-28', to: '2026-12-04' });
    expect(found).toMatchObject({ units: 2, adsExpense: 3 });
  });

  it('counts an empty failure reserve as zero', () => {
    const data = shop({
      products: [
        product({
          variants: [variant({ cost: { ...COST, failureReserve: 0 } })],
        }),
      ],
    });

    expect(only(data).productionCost).toBe(70);
  });

  it('charges each unit by the price paid for it', () => {
    const data = shop({
      products: [
        product({ variants: [variant(), variant({ modelId: '12' })] }),
      ],
      items: [
        sale({ quantity: 2, price: 25.9 }),
        sale({ modelId: '12', quantity: 1, price: 79.99 }),
        sale({ modelId: '12', quantity: 1, price: 80 }),
        sale({ modelId: '12', quantity: 3, price: 0 }),
      ],
    });

    const found = only(data);

    expect(found.variants.map((v) => v.shopeeFee)).toEqual([19.36, 47.7]);
    expect(found.shopeeFee).toBe(67.06);
  });

  it('matches the reference week of the toothbrush holder', () => {
    const cost = {
      filamentCost: 2.38,
      energyCost: 0.18,
      packagingCost: 1,
      failureReserve: 0,
    };
    const data = shop({
      products: [
        product({
          variants: [variant({ cost }), variant({ modelId: '12', cost })],
        }),
      ],
      items: [
        sale({ quantity: 12, price: 20.9 }),
        sale({ quantity: 4, price: 25.9 }),
        sale({ modelId: '12', quantity: 4, price: 20.9 }),
      ],
      campaigns: [campaign({ days: [adDay(2, { expense: 100.39 })] })],
    });

    expect(only(data)).toMatchObject({
      revenue: 438,
      shopeeFee: 177.6,
      productionCost: 71.2,
      adsExpense: 100.39,
      netProfit: 88.81,
    });
  });

  it.each([
    [20, 'healthy'],
    [19.99, 'warning'],
    [0, 'warning'],
    [-0.01, 'loss'],
  ])('classifies a profit of %s over 100 as %s', (profit, status) => {
    const free = {
      filamentCost: 0,
      energyCost: 0,
      packagingCost: 0,
      failureReserve: 0,
    };
    const data = shop({
      products: [product({ variants: [variant({ cost: free })] })],
      items: [sale({ quantity: 1, price: 100 })],
      campaigns: [
        campaign({
          days: [adDay(2, { expense: Math.round((66 - profit) * 100) / 100 })],
        }),
      ],
    });

    expect(only(data)).toMatchObject({ netProfit: profit, status });
  });

  it('has no data when an active variation has no cost, even unsold', () => {
    const data = shop({
      products: [
        product({
          variants: [variant(), variant({ modelId: '12', cost: null })],
        }),
      ],
    });

    expect(only(data)).toMatchObject({
      status: 'no_data',
      units: 10,
      revenue: 500,
      adsExpense: 80,
      productionCost: null,
      shopeeFee: null,
      netProfit: null,
      marginPct: null,
      breakEvenRoas: null,
      missingCosts: [{ modelId: '12', name: 'Azul', inCatalog: true }],
      missingVariantWarning: false,
    });
  });

  it('ignores an inactive variation without cost and without sales', () => {
    const data = shop({
      products: [
        product({
          variants: [
            variant(),
            variant({ modelId: '12', isActive: false, cost: null }),
          ],
        }),
      ],
    });

    expect(only(data)).toMatchObject({ status: 'healthy', missingCosts: [] });
  });

  it.each([
    [1, 'loss'],
    [0, 'no_sales'],
  ])('without sales and %s of ads is %s', (expense, status) => {
    const data = shop({
      items: [],
      campaigns: [campaign({ days: [adDay(2, { expense })] })],
    });

    expect(only(data)).toMatchObject({ status, marginPct: null });
  });

  it('gives any model id of a product without variations to its only one', () => {
    const data = shop({
      products: [
        product({ singleModelId: '0', variants: [variant({ modelId: '0' })] }),
      ],
      items: [sale({ modelId: '987' }), sale({ modelId: '0' })],
    });

    expect(only(data)).toMatchObject({
      units: 20,
      missingVariantWarning: false,
      variants: [{ modelId: '0', units: 20 }],
    });
  });

  it('warns about an unknown model id of a product with variations', () => {
    const data = shop({
      items: [sale(), sale({ modelId: '987', modelName: 'Antiga' })],
    });

    expect(only(data)).toMatchObject({
      status: 'no_data',
      missingVariantWarning: true,
      missingCosts: [{ modelId: '987', name: 'Antiga', inCatalog: false }],
      revenue: 1000,
    });
  });

  it('keeps a sold product that is not in the catalog', () => {
    const data = shop({ products: [], campaigns: [] });

    expect(only(data)).toMatchObject({
      name: 'Vaso',
      status: 'no_data',
      missingVariantWarning: true,
      revenue: 500,
    });
  });

  it('takes spend of every campaign of the product and splits none', () => {
    const data = shop({
      campaigns: [
        campaign({ days: [adDay(2, { expense: 30 })] }),
        campaign({
          campaignId: '2',
          isRunning: false,
          days: [adDay(3, { expense: 50 })],
        }),
        campaign({ campaignId: '3', itemIds: ['100', '200'] }),
      ],
    });

    expect(only(data).adsExpense).toBe(80);
  });

  it('leaves items sold at zero out and lists them', () => {
    const data = shop({
      items: [sale({ quantity: 1 }), sale({ quantity: 2, price: 0 })],
    });

    expect(only(data)).toMatchObject({
      units: 1,
      revenue: 500 / 10,
      productionCost: 7.5,
      comboItems: [{ modelId: '11', name: 'Azul', units: 2 }],
      complete: false,
    });
  });

  it('is unknown for an item nobody has', () => {
    expect(findProduct(shop(), '999', '30d', NOW).product).toBeNull();
  });
});

describe('completeness', () => {
  const changed = (change: (data: ShopData) => void) => {
    const data = shop();
    change(data);
    return only(data).complete;
  };

  it.each<[string, (data: ShopData) => void]>([
    ['orders start too late', (d) => (d.sales.coveredFrom = noonBack(29))],
    ['orders never synced', (d) => (d.sales.coveredFrom = null)],
    ['an order is pending', (d) => (d.sales.failedOrders = 1)],
    ['an ad day is missing', (d) => d.ads.coveredDays.splice(4, 1)],
    [
      'its campaign failed',
      (d) => (d.ads.campaigns[0].failedDays = [d.ads.coveredDays[3]]),
    ],
    [
      'spend has no known item',
      (d) =>
        d.ads.campaigns.push(
          campaign({ campaignId: '9', itemIds: [], hasUnknownItems: true }),
        ),
    ],
    [
      'the settings of its campaign were not read',
      (d) => (d.ads.campaigns[0].hasUnreadSettings = true),
    ],
    [
      'spend of unknown owner could not be read',
      (d) =>
        d.ads.campaigns.push(
          campaign({
            campaignId: '9',
            itemIds: [],
            days: [],
            hasUnknownItems: true,
            failedDays: [d.ads.coveredDays[3]],
          }),
        ),
    ],
  ])('is false when %s', (_, change) => {
    expect(changed(change)).toBe(false);
  });

  it('stays true when the campaign of another product failed', () => {
    expect(
      changed((d) =>
        d.ads.campaigns.push(
          campaign({
            campaignId: '2',
            itemIds: ['200'],
            failedDays: [d.ads.coveredDays[3]],
          }),
        ),
      ),
    ).toBe(true);
  });

  it('lists active products plus inactive ones that moved', () => {
    const data = shop({
      products: [
        product(),
        product({ itemId: '200', isActive: false }),
        product({ itemId: '300', isActive: false }),
        product({ itemId: '400', variants: [] }),
      ],
      items: [sale({ itemId: '200' })],
      campaigns: [],
    });

    expect(
      analyze(data, '30d', NOW)
        .products.map((p) => p.itemId)
        .sort(),
    ).toEqual(['100', '200', '400']);
  });
});
