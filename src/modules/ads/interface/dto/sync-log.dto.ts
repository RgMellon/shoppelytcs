import type { SyncLog } from '../../domain/sync-log';

export interface SyncLogDto {
  id: string;
  trigger: string;
  status: string | null;
  syncedFrom: string;
  syncedTo: string;
  listingComplete: boolean;
  campaignsFound: number;
  campaignsSynced: number;
  campaignsFailed: number;
  errors: SyncLogDto.Error[];
  startedAt: string;
  finishedAt: string | null;
}

export namespace SyncLogDto {
  export interface Error {
    campaignId: string | null;
    from: string | null;
    to: string | null;
    code: string;
  }

  export function from(log: SyncLog): SyncLogDto {
    return {
      id: log.id,
      trigger: log.trigger,
      status: log.status,
      syncedFrom: log.syncedFrom,
      syncedTo: log.syncedTo,
      listingComplete: log.listingComplete,
      campaignsFound: log.campaignsFound,
      campaignsSynced: log.campaignsSynced,
      campaignsFailed: log.campaignsFailed,
      errors: log.errors,
      startedAt: log.startedAt.toISOString(),
      finishedAt: log.finishedAt?.toISOString() ?? null,
    };
  }
}
