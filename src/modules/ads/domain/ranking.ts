import type { Campaign } from './campaign';
import { healthOf, totalsOf } from './metrics';
import type { DailyMetrics } from './performance';

export type CampaignDay = DailyMetrics & { campaignId: string };

export function rankBySpend(campaigns: Campaign[], days: CampaignDay[]) {
  const byCampaign = new Map<string, CampaignDay[]>();
  for (const day of days) {
    const own = byCampaign.get(day.campaignId) ?? [];
    own.push(day);
    byCampaign.set(day.campaignId, own);
  }
  return campaigns
    .map((campaign) => ({
      campaign,
      ...healthOf(totalsOf(byCampaign.get(campaign.campaignId) ?? [])),
    }))
    .sort(
      (a, b) =>
        b.expense - a.expense ||
        compareIds(a.campaign.campaignId, b.campaign.campaignId),
    );
}

export function compareIds(a: string, b: string) {
  const difference = BigInt(a) - BigInt(b);
  return difference > 0n ? 1 : difference < 0n ? -1 : 0;
}
