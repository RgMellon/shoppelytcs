import { adTotals, campaignsOf, failedWithin } from './ad-attribution';
import { isProductComplete } from './completeness';
import { cents, reais, sum } from './money';
import { daysOf, instantsOf } from './period';
import { productProfit } from './profit';
import { soldWithin, variantSales } from './sales';
import { feeTier } from './shopee-fee';
import type { CatalogProduct, DayRange, ShopData } from './shop-data';

export type MissingReason =
  | 'orders_not_synced'
  | 'ads_not_synced'
  | 'orders_failed'
  | 'free_items'
  | 'missing_cost'
  | 'missing_price';

export function salesAndProfit(
  data: ShopData,
  product: CatalogProduct,
  window: DayRange,
) {
  const { profit, sold } = profitOf(data, product, window);
  const adsCents = cents(profit.adsExpense);
  const shares = splitByUnits(
    adsCents,
    profit.variants.map((variant) => variant.units),
  );
  const variants = profit.variants.map((variant, index) => {
    const share = shares[index];
    const net =
      variant.contributionProfit === null
        ? null
        : cents(variant.contributionProfit) - share;
    return {
      name: variant.name,
      units: variant.units,
      revenue: variant.revenue,
      feeTiers: tiersOf(
        sold.filter(
          (item) => (product.singleModelId ?? item.modelId) === variant.modelId,
        ),
      ),
      fee: variant.shopeeFee,
      productionCost: variant.productionCost,
      ads: reais(share),
      profit: net === null ? null : reais(net),
      marginPct: net === null ? null : percent(net, cents(variant.revenue)),
    };
  });
  return {
    ...completeness(data, product, window, profit.missingCosts.length > 0),
    variants,
    total: {
      units: profit.units,
      revenue: profit.revenue,
      fee: profit.shopeeFee,
      productionCost: profit.productionCost,
      ads: profit.adsExpense,
      profit: profit.netProfit,
      marginPct:
        profit.netProfit === null
          ? null
          : percent(cents(profit.netProfit), cents(profit.revenue)),
    },
    adsWithoutSales: !profit.units && adsCents > 0,
    shopAds: reais(adTotals(data.ads.campaigns, window).expenseCents),
    productAds: profit.adsExpense,
  };
}

export function splitByUnits(totalCents: number, units: number[]) {
  const allUnits = sum(units, (count) => count);
  if (!allUnits) return units.map(() => 0);
  const shares = units.map((count) =>
    Math.floor((totalCents * count) / allUnits),
  );
  const left = totalCents - sum(shares, (share) => share);
  units
    .map((count, index) => ({
      index,
      remainder: (totalCents * count) % allUnits,
    }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index)
    .slice(0, left)
    .forEach(({ index }) => shares[index]++);
  return shares;
}

function profitOf(data: ShopData, product: CatalogProduct, window: DayRange) {
  const sold = soldWithin(data.sales.items, window).filter(
    (item) => item.itemId === product.itemId,
  );
  const profit = productProfit(
    product.itemId,
    product.name,
    product,
    variantSales(product, sold),
    adTotals(campaignsOf(data.ads.campaigns, product.itemId), window),
  );
  return { profit, sold };
}

function completeness(
  data: ShopData,
  product: CatalogProduct,
  window: DayRange,
  missingCost: boolean,
) {
  const reasons: MissingReason[] = [];
  const { sales, ads } = data;
  const own = campaignsOf(ads.campaigns, product.itemId);
  if (!sales.coveredFrom || sales.coveredFrom > instantsOf(window).from) {
    reasons.push('orders_not_synced');
  }
  if (sales.failedOrders) reasons.push('orders_failed');
  const covered = new Set(ads.coveredDays);
  const adsMissing =
    daysOf(window).some((day) => !covered.has(day)) ||
    own.some(
      (campaign) =>
        campaign.hasUnreadSettings || failedWithin(campaign, window),
    );
  const free = soldWithin(sales.items, window).some(
    (item) => item.itemId === product.itemId && item.price === 0,
  );
  if (free) reasons.push('free_items');
  if (
    adsMissing ||
    (!reasons.length && !isProductComplete(data, product.itemId, window))
  ) {
    reasons.push('ads_not_synced');
  }
  if (missingCost) reasons.push('missing_cost');
  return { complete: !reasons.length, reasons };
}

function tiersOf(items: { price: number }[]) {
  const tiers = items
    .filter((item) => item.price > 0)
    .map((item) => feeTier(cents(item.price)));
  return [...new Set(tiers)].map(({ percent, fixedCents }) => ({
    percent,
    fixed: reais(fixedCents),
  }));
}

function percent(part: number, whole: number) {
  return whole ? Math.round((part * 1000) / whole) / 10 : null;
}
