import { adTotals, campaignsOf, ownerItemOf } from './ad-attribution';
import { isProductComplete, isShopComplete } from './completeness';
import { closedDays, PERIOD_DAYS, type Period } from './period';
import { productProfit, type ProductProfit } from './profit';
import { soldWithin, variantSales } from './sales';
import type { DayRange, ShopData } from './shop-data';

const FIXED_WINDOW_DAYS = 30;

export interface ProductAnalysis extends ProductProfit {
  complete: boolean;
}

export function dataWindow(period: Period, now: Date) {
  return closedDays(Math.max(PERIOD_DAYS[period], FIXED_WINDOW_DAYS), now);
}

export function analyze(data: ShopData, period: Period, now: Date) {
  const window = closedDays(PERIOD_DAYS[period], now);
  const moved = movedItems(data, window);
  const listed = new Set(
    data.catalog.products
      .filter((product) => product.isActive)
      .map((product) => product.itemId),
  );
  for (const itemId of moved) listed.add(itemId);
  const products = [...listed].map((itemId) =>
    analyzeProduct(data, itemId, window),
  );
  return {
    window,
    products,
    complete: isShopComplete(data, window, products),
  };
}

export function findProduct(
  data: ShopData,
  itemId: string,
  period: Period,
  now: Date,
) {
  const window = closedDays(PERIOD_DAYS[period], now);
  const known =
    data.catalog.products.some((product) => product.itemId === itemId) ||
    movedItems(data, window).has(itemId);
  return {
    window,
    product: known ? analyzeProduct(data, itemId, window) : null,
  };
}

function analyzeProduct(
  data: ShopData,
  itemId: string,
  window: DayRange,
): ProductAnalysis {
  const product = data.catalog.products.find((p) => p.itemId === itemId);
  const sold = soldWithin(data.sales.items, window).filter(
    (item) => item.itemId === itemId,
  );
  const profit = productProfit(
    itemId,
    product?.name ?? sold[0]?.itemName ?? null,
    product,
    variantSales(product, sold),
    adTotals(campaignsOf(data.ads.campaigns, itemId), window),
  );
  return { ...profit, complete: isProductComplete(data, itemId, window) };
}

function movedItems(data: ShopData, window: DayRange) {
  const items = new Set(
    soldWithin(data.sales.items, window).map((item) => item.itemId),
  );
  for (const campaign of data.ads.campaigns) {
    const owner = ownerItemOf(campaign);
    if (owner && adTotals([campaign], window).expenseCents > 0) {
      items.add(owner);
    }
  }
  return items;
}
