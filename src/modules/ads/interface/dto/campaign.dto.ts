import type { Campaign } from '../../domain/campaign';

export interface CampaignDto {
  campaignId: string;
  name: string | null;
  adType: string | null;
  placement: string | null;
  status: string | null;
  itemIds: string[];
  isListed: boolean;
  budget: number | null;
  startsAt: string | null;
  endsAt: string | null;
}

export namespace CampaignDto {
  export function from(campaign: Campaign): CampaignDto {
    return {
      campaignId: campaign.campaignId,
      name: campaign.name,
      adType: campaign.adType,
      placement: campaign.placement,
      status: campaign.status,
      itemIds: campaign.itemIds,
      isListed: campaign.isListed,
      budget: campaign.budget,
      startsAt: campaign.startsAt?.toISOString() ?? null,
      endsAt: campaign.endsAt?.toISOString() ?? null,
    };
  }
}
