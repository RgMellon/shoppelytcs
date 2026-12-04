import type {
  AdOwner,
  Campaign,
  CampaignSettings,
  ListedCampaign,
} from './campaign';
import type { DayWindow } from './day-window';
import type { DailyMetrics } from './performance';
import type { NewSyncLog, SyncLog, SyncResult } from './sync-log';

export const AD_REPOSITORY = Symbol('AD_REPOSITORY');

export interface Slice {
  skip: number;
  take: number;
}

export interface AdRepository {
  saveListed(
    owner: AdOwner,
    campaigns: ListedCampaign[],
    listedAt: Date,
  ): Promise<void>;
  markUnlisted(
    owner: AdOwner,
    listedIds: string[],
    unlistedAt: Date,
  ): Promise<void>;
  findUnlisted(owner: AdOwner): Promise<Campaign[]>;
  saveSettings(owner: AdOwner, settings: CampaignSettings): Promise<void>;
  saveDays(
    owner: AdOwner,
    campaignId: string,
    days: DailyMetrics[],
  ): Promise<void>;
  findCampaign(owner: AdOwner, campaignId: string): Promise<Campaign | null>;
  findDays(
    owner: AdOwner,
    campaignId: string,
    window: DayWindow,
  ): Promise<DailyMetrics[]>;
  startLog(owner: AdOwner, log: NewSyncLog): Promise<SyncLog>;
  findLogs(
    owner: AdOwner,
    slice: Slice,
  ): Promise<{ logs: SyncLog[]; total: number }>;
  finishLog(id: string, result: SyncResult): Promise<SyncLog>;
}
