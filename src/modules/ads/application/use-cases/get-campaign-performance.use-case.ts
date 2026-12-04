import { CampaignNotFoundError } from '../../../../common/errors/ads.errors';
import type { AdRepository } from '../../domain/ad.repository';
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
    const window = periodWindow(period, this.now());
    const days = await this.ads.findDays(owner, campaignId, window);
    return {
      campaign,
      period,
      ...window,
      days: days.map((day) => ({
        date: day.date,
        directItems: day.directItems,
        broadItems: day.broadItems,
        ...healthOf(totalsOf([day])),
      })),
    };
  }
}
