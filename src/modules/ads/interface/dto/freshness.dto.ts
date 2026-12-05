import type { Freshness } from '../../domain/coverage';

export function freshnessDto({
  complete,
  lastSyncedAt,
  failedCampaigns,
}: Freshness) {
  return {
    complete,
    lastSyncedAt: lastSyncedAt?.toISOString() ?? null,
    failedCampaigns,
  };
}
