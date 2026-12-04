import type { CatalogState } from '../../domain/sync-run';

export interface SyncStatusDto {
  lastSyncedAt: string | null;
  lastRun: SyncStatusDto.Run | null;
  totalProducts: number;
  totalVariants: number;
}

export namespace SyncStatusDto {
  export interface Run {
    startedAt: string;
    finishedAt: string | null;
    status: string | null;
    productsFound: number;
    productsSaved: number;
    variantsSaved: number;
    productsFailed: number;
    productsDeactivated: number;
    errors: { itemId: string | null; code: string }[];
  }

  export function from(state: CatalogState): SyncStatusDto {
    const run = state.lastRun;
    return {
      lastSyncedAt: state.lastSyncedAt?.toISOString() ?? null,
      lastRun: run && {
        ...run,
        startedAt: run.startedAt.toISOString(),
        finishedAt: run.finishedAt?.toISOString() ?? null,
      },
      totalProducts: state.totalProducts,
      totalVariants: state.totalVariants,
    };
  }
}
