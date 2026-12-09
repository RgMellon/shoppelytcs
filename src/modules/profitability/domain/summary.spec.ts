import {
  adDay,
  campaign,
  NOW,
  product,
  sale,
  shop,
  variant,
} from '../../../../test/support/profitability-data';
import { analyze } from './analysis';
import type { ShopData } from './shop-data';
import { summarizeShop } from './summary';

const summaryOf = (data: ShopData) => {
  const { products, window } = analyze(data, '30d', NOW);
  return summarizeShop(products, data.ads.campaigns, window);
};

const spend = (campaignId: string, itemIds: string[], expense: number) =>
  campaign({ campaignId, itemIds, days: [adDay(2, { expense })] });

const mixed = () =>
  shop({
    products: [
      product(),
      product({ itemId: '200' }),
      product({ itemId: '300', variants: [variant({ cost: null })] }),
      product({ itemId: '400' }),
    ],
    items: [
      sale(),
      sale({ itemId: '200', quantity: 1 }),
      sale({ itemId: '300', quantity: 2 }),
    ],
    campaigns: [
      spend('1', ['100'], 80),
      spend('2', ['200'], 78),
      spend('3', ['300'], 7),
      spend('4', ['100', '200'], 20),
      spend('5', [], 10),
    ],
  });

describe('shop summary', () => {
  it('keeps known profit, ads without owner and missing costs apart', () => {
    expect(summaryOf(mixed())).toEqual({
      products: {
        total: 4,
        healthy: 1,
        warning: 0,
        loss: 1,
        no_data: 1,
        no_sales: 1,
      },
      totals: { revenue: 650, adsExpense: 195 },
      known: {
        revenue: 550,
        productionCost: 82.5,
        shopeeFee: 159.5,
        adsExpense: 158,
      },
      profitKnown: 150,
      marginPct: 0.2727,
      unattributedAdsExpense: 30,
      productsWithoutCost: [
        {
          itemId: '300',
          name: 'Vaso',
          revenue: 100,
          adsExpense: 7,
          missingCosts: [{ modelId: '11', name: 'Azul', inCatalog: true }],
        },
      ],
    });
  });

  it('has no profit, not zero, when nothing has a cost', () => {
    const data = shop({
      products: [product({ variants: [variant({ cost: null })] })],
    });

    expect(summaryOf(data)).toMatchObject({
      profitKnown: null,
      marginPct: null,
    });
  });

  it('has no margin without revenue', () => {
    expect(summaryOf(shop({ items: [] }))).toMatchObject({
      profitKnown: -80,
      marginPct: null,
    });
  });
});

describe('shop completeness', () => {
  const complete = (change: (data: ShopData) => void) => {
    const data = shop();
    change(data);
    return analyze(data, '30d', NOW).complete;
  };

  it('is true when everything was read', () => {
    expect(complete(() => {})).toBe(true);
  });

  it.each<[string, (data: ShopData) => void]>([
    ['nothing was read', (d) => (d.ads.coveredDays = [])],
    [
      'a campaign of nobody listed failed',
      (d) =>
        d.ads.campaigns.push(
          campaign({
            campaignId: '2',
            itemIds: [],
            days: [],
            failedDays: [d.ads.coveredDays[3]],
          }),
        ),
    ],
    [
      'settings of a campaign were not read',
      (d) => (d.ads.campaigns[0].hasUnreadSettings = true),
    ],
    [
      'one product is incomplete',
      (d) => d.sales.items.push(sale({ price: 0 })),
    ],
  ])('is false when %s', (_, change) => {
    expect(complete(change)).toBe(false);
  });
});
