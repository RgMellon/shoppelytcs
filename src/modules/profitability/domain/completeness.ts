import { campaignsOf, adTotals, failedWithin } from './ad-attribution';
import { daysOf, instantsOf } from './period';
import { soldWithin } from './sales';
import type { DayRange, ShopData } from './shop-data';

export function isShopRead({ sales, ads }: ShopData, window: DayRange) {
  const covered = new Set(ads.coveredDays);
  const spendWithoutOwner = ads.campaigns.some(
    (campaign) =>
      campaign.hasUnknownItems &&
      (adTotals([campaign], window).expenseCents > 0 ||
        failedWithin(campaign, window)),
  );
  return (
    !!sales.coveredFrom &&
    sales.coveredFrom <= instantsOf(window).from &&
    !sales.failedOrders &&
    daysOf(window).every((day) => covered.has(day)) &&
    !spendWithoutOwner
  );
}

export function isProductComplete(
  data: ShopData,
  itemId: string,
  window: DayRange,
) {
  return (
    isShopRead(data, window) &&
    !campaignsOf(data.ads.campaigns, itemId).some(
      (campaign) =>
        campaign.hasUnreadSettings || failedWithin(campaign, window),
    ) &&
    !soldWithin(data.sales.items, window).some(
      (item) => item.itemId === itemId && item.price === 0,
    )
  );
}

export function isShopComplete(
  data: ShopData,
  window: DayRange,
  products: { complete: boolean }[],
) {
  return (
    isShopRead(data, window) &&
    !data.ads.campaigns.some(
      (campaign) =>
        campaign.hasUnreadSettings || failedWithin(campaign, window),
    ) &&
    products.every((product) => product.complete)
  );
}
