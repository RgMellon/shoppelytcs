import type { DayWindow } from './day-window';

export type SyncTrigger = 'manual' | 'scheduled';

export type SyncStatus = 'success' | 'partial' | 'failed';

export interface SyncError {
  campaignId: string | null;
  from: string | null;
  to: string | null;
  code: string;
}

export interface SyncResult {
  status: SyncStatus;
  listingComplete: boolean;
  campaignIds: string[];
  campaignsFound: number;
  campaignsSynced: number;
  campaignsFailed: number;
  errors: SyncError[];
  finishedAt: Date;
}

export interface SyncLog extends Omit<SyncResult, 'status' | 'finishedAt'> {
  id: string;
  trigger: SyncTrigger;
  syncedFrom: string;
  syncedTo: string;
  status: SyncStatus | null;
  startedAt: Date;
  finishedAt: Date | null;
}

export type NewSyncLog = Pick<SyncLog, 'trigger' | 'startedAt'> & {
  window: DayWindow;
};

export function syncStatus(
  campaignsWithData: number,
  errors: SyncError[],
): SyncStatus {
  if (!errors.length) return 'success';
  return campaignsWithData ? 'partial' : 'failed';
}
