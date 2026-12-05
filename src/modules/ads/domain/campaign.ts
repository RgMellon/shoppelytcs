export interface AdOwner {
  userId: string;
  shopId: bigint;
}

export interface ListedCampaign {
  campaignId: string;
  adType: string | null;
}

export interface CampaignDuration {
  startsAt: Date | null;
  endsAt: Date | null;
}

export interface ReportedDuration {
  startsAt: Date | null;
  endsAt: Date | null | undefined;
}

export interface CampaignSettings {
  campaignId: string;
  name: string | null;
  adType: string | null;
  placement: string | null;
  status: string | null;
  itemIds: string[] | null;
  budget: number | null;
  duration: ReportedDuration | null;
}

export interface Campaign extends CampaignDuration {
  campaignId: string;
  name: string | null;
  adType: string | null;
  placement: string | null;
  status: string | null;
  itemIds: string[];
  isListed: boolean;
  budget: number | null;
  lastListedAt: Date | null;
  unlistedAt: Date | null;
}
