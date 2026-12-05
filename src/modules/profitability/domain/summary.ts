import { adTotals, unattributed } from './ad-attribution';
import type { ProductAnalysis } from './analysis';
import { cents, ratio, reais, sum } from './money';
import { compareItems } from './ordering';
import { STATES, type ProductState } from './profit';
import type { AdCampaign, DayRange } from './shop-data';

export function summarizeShop(
  products: ProductAnalysis[],
  campaigns: AdCampaign[],
  window: DayRange,
) {
  const costed = products.filter((product) => product.status !== 'no_data');
  const total = (
    of: ProductAnalysis[],
    read: (product: ProductAnalysis) => number,
  ) => sum(of, (product) => cents(read(product)));
  const without = unattributed(campaigns);
  const orphan = adTotals(without, window).expenseCents;
  const knownRevenue = total(costed, (p) => p.revenue);
  const profit = costed.length ? total(costed, (p) => p.netProfit!) : null;
  const counts = Object.fromEntries(
    STATES.map((state) => [
      state,
      products.filter((product) => product.status === state).length,
    ]),
  ) as Record<ProductState, number>;
  return {
    products: { total: products.length, ...counts },
    totals: {
      revenue: reais(total(products, (p) => p.revenue)),
      adsExpense: reais(total(products, (p) => p.adsExpense) + orphan),
    },
    known: {
      revenue: reais(knownRevenue),
      productionCost: reais(total(costed, (p) => p.productionCost!)),
      shopeeFee: reais(total(costed, (p) => p.shopeeFee!)),
      adsExpense: reais(total(costed, (p) => p.adsExpense)),
    },
    profitKnown: profit === null ? null : reais(profit),
    marginPct: profit === null ? null : ratio(profit, knownRevenue),
    unattributedAdsExpense: reais(orphan),
    productsWithoutCost: products
      .filter((product) => product.status === 'no_data')
      .sort((a, b) => b.revenue - a.revenue || compareItems(a, b))
      .map(({ itemId, name, revenue, adsExpense, missingCosts }) => ({
        itemId,
        name,
        revenue,
        adsExpense,
        missingCosts,
      })),
  };
}
