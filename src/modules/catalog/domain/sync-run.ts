export type SyncStatus = 'success' | 'partial' | 'failed';

export interface SyncError {
  itemId: string | null;
  code: string;
}

export interface SyncSummary {
  status: SyncStatus;
  productsFound: number;
  productsSaved: number;
  variantsSaved: number;
  productsFailed: number;
  productsDeactivated: number;
  errors: SyncError[];
}

export interface SyncRun extends Omit<SyncSummary, 'status'> {
  startedAt: Date;
  finishedAt: Date | null;
  status: SyncStatus | null;
}

export interface CatalogState {
  lastSyncedAt: Date | null;
  lastRun: SyncRun | null;
  totalProducts: number;
  totalVariants: number;
}

export function syncStatus(
  { productsSaved, errors }: SyncSummary,
  { listingUnconfirmed }: { listingUnconfirmed: boolean },
): SyncStatus {
  if (listingUnconfirmed) return 'partial';
  if (!errors.length) return 'success';
  return productsSaved ? 'partial' : 'failed';
}
