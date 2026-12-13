import type { AdRepository } from '../../domain/ad.repository';
import {
  coveredDays,
  lastSyncedAt,
  pendingFailures,
  unreadSettings,
} from '../../domain/coverage';
import type { DayWindow } from '../../domain/day-window';
import type { AdAccess } from '../ad-access';

export class ReadAdSpendUseCase {
  constructor(
    private readonly ads: AdRepository,
    private readonly access: AdAccess,
  ) {}

  async execute(userId: string, window: DayWindow) {
    const owner = await this.access.ownerOf(userId);
    if (!owner) return { syncedAt: null, coveredDays: [], campaigns: [] };
    const [campaigns, days, logs] = await Promise.all([
      this.ads.findCampaigns(owner),
      this.ads.findAllDays(owner, window),
      this.ads.finishedLogs(owner),
    ]);
    const failures = pendingFailures(logs);
    const unread = unreadSettings(logs);
    return {
      syncedAt: lastSyncedAt(logs),
      coveredDays: [...coveredDays(logs)],
      campaigns: campaigns.map((campaign) => ({
        campaignId: campaign.campaignId,
        itemIds: campaign.itemIds,
        isRunning: campaign.status === 'ongoing' && campaign.isListed,
        hasUnreadSettings: campaign.isListed && unread.has(campaign.campaignId),
        hasUnknownItems:
          !campaign.itemIds.length && unread.has(campaign.campaignId),
        failedDays: [...(failures.get(campaign.campaignId) ?? [])],
        days: days
          .filter((day) => day.campaignId === campaign.campaignId)
          .map(
            ({
              date,
              expense,
              directGmv,
              directOrders,
              impressions,
              clicks,
            }) => ({
              date,
              expense,
              directGmv,
              directOrders,
              impressions,
              clicks,
            }),
          ),
      })),
    };
  }
}
