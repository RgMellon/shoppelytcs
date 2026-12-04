import type { SyncLog } from '../../domain/sync-log';

export interface SyncLogDto {
  id: string;
  trigger: string;
  status: string | null;
  syncedFrom: string;
  syncedTo: string;
  listingComplete: boolean;
  ordersFound: number;
  ordersSaved: number;
  errors: SyncLogDto.Error[];
  startedAt: string;
  finishedAt: string | null;
}

export namespace SyncLogDto {
  export interface Error {
    orderSn: string | null;
    from: string | null;
    to: string | null;
    code: string;
  }

  export function from(log: SyncLog): SyncLogDto {
    return {
      id: log.id,
      trigger: log.trigger,
      status: log.status,
      syncedFrom: log.syncedFrom.toISOString(),
      syncedTo: log.syncedTo.toISOString(),
      listingComplete: log.listingComplete,
      ordersFound: log.ordersFound,
      ordersSaved: log.ordersSaved,
      errors: log.errors,
      startedAt: log.startedAt.toISOString(),
      finishedAt: log.finishedAt?.toISOString() ?? null,
    };
  }
}
