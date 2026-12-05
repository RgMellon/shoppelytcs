import type { Period } from '../domain/period';
import type { DayRange, ShopData } from '../domain/shop-data';

export function header(
  period: Period,
  window: DayRange,
  data: ShopData,
  complete: boolean,
) {
  return {
    period,
    ...window,
    periodEnd: 'yesterday' as const,
    note: 'shopee_summary_includes_today' as const,
    complete,
    ordersSyncedAt: data.sales.syncedAt,
    adsSyncedAt: data.ads.syncedAt,
    catalogSyncedAt: data.catalog.syncedAt,
  };
}
