import { CampaignNotFoundError } from '../../../../common/errors/ads.errors';
import type { AdRepository } from '../../domain/ad.repository';
import { freshness } from '../../domain/coverage';
import { healthOf, totalsOf } from '../../domain/metrics';
import { periodWindow, type Period } from '../../domain/period';
import type { AdAccess } from '../ad-access';

export class GetCampaignPerformanceUseCase {
  constructor(
    private readonly ads: AdRepository,
    private readonly access: AdAccess,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(userId: string, campaignId: string, period: Period) {
    const owner = await this.access.ownerOf(userId);
    const campaign = owner && (await this.ads.findCampaign(owner, campaignId));
    if (!owner || !campaign) throw new CampaignNotFoundError();
    const now = this.now();
    const window = periodWindow(period, now);
    const [days, logs] = await Promise.all([
      this.ads.findDays(owner, campaignId, window),
      this.ads.finishedLogs(owner),
    ]);
    return {
      campaign,
      period,
      ...window,
      ...freshness(logs, window, now, campaignId),
      days: days.map((day) => ({
        date: day.date,
        directItems: day.directItems,
        broadItems: day.broadItems,
        ...healthOf(totalsOf([day])),
      })),
    };
  }
}
