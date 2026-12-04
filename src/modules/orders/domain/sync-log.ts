export type SyncTrigger = 'manual' | 'scheduled';

export type SyncStatus = 'success' | 'partial' | 'failed';

export interface SyncError {
  orderSn: string | null;
  from: string | null;
  to: string | null;
  code: string;
}

export interface SyncResult {
  status: SyncStatus;
  listingComplete: boolean;
  ordersFound: number;
  ordersSaved: number;
  errors: SyncError[];
  finishedAt: Date;
}

export interface SyncLog extends Omit<SyncResult, 'status' | 'finishedAt'> {
  id: string;
  trigger: SyncTrigger;
  syncedFrom: Date;
  syncedTo: Date;
  status: SyncStatus | null;
  startedAt: Date;
  finishedAt: Date | null;
}

export type NewSyncLog = Pick<
  SyncLog,
  'trigger' | 'syncedFrom' | 'syncedTo' | 'startedAt'
>;

export function syncStatus(
  ordersSaved: number,
  errors: SyncError[],
): SyncStatus {
  if (!errors.length) return 'success';
  return ordersSaved ? 'partial' : 'failed';
}
