import { cents, sum } from './money';
import { isWithin } from './period';
import type { AdCampaign, DayRange } from './shop-data';

export interface AdTotals {
  expenseCents: number;
  directGmvCents: number;
  directOrders: number;
  impressions: number;
  clicks: number;
}

export function ownerItemOf(campaign: AdCampaign): string | null {
  return campaign.itemIds.length === 1 ? campaign.itemIds[0] : null;
}

export function campaignsOf(campaigns: AdCampaign[], itemId: string) {
  return campaigns.filter((campaign) => ownerItemOf(campaign) === itemId);
}

export function unattributed(campaigns: AdCampaign[]) {
  return campaigns.filter((campaign) => ownerItemOf(campaign) === null);
}

export function adTotals(campaigns: AdCampaign[], window: DayRange): AdTotals {
  const days = campaigns
    .flatMap((campaign) => campaign.days)
    .filter((day) => isWithin(day.date, window));
  return {
    expenseCents: sum(days, (day) => cents(day.expense)),
    directGmvCents: sum(days, (day) => cents(day.directGmv)),
    directOrders: sum(days, (day) => day.directOrders),
    impressions: sum(days, (day) => day.impressions),
    clicks: sum(days, (day) => day.clicks),
  };
}

export function failedWithin(campaign: AdCampaign, window: DayRange) {
  return campaign.failedDays.some((day) => isWithin(day, window));
}
