import type { CampaignSettings, ListedCampaign } from './campaign';
import type { DayWindow } from './day-window';
import type { DraftDay } from './performance';

export const AD_SOURCE = Symbol('AD_SOURCE');

export interface CampaignPage {
  campaigns: ListedCampaign[];
  hasNextPage: boolean;
}

export interface Balance {
  balance: number;
  measuredAt: Date;
}

export interface AdSession {
  shopId: bigint;
  listPage(offset: number): Promise<CampaignPage>;
  settings(campaignIds: string[]): Promise<CampaignSettings[]>;
  performance(
    campaignIds: string[],
    window: DayWindow,
  ): Promise<Map<string, DraftDay[]>>;
  balance(): Promise<Balance>;
}

export interface AdSource {
  open(userId: string): Promise<AdSession>;
}
