import { offsetOf, type PageRequest } from '../../../../common/pagination';
import type { AdRepository } from '../../domain/ad.repository';
import { freshness, NEVER_SYNCED } from '../../domain/coverage';
import { periodWindow, type Period } from '../../domain/period';
import { rankBySpend } from '../../domain/ranking';
import type { AdAccess } from '../ad-access';

export interface ListCampaignsRequest extends PageRequest {
  status?: string;
  period: Period;
}

export class ListCampaignsUseCase {
  constructor(
    private readonly ads: AdRepository,
    private readonly access: AdAccess,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(userId: string, request: ListCampaignsRequest) {
    const { page, pageSize, status, period } = request;
    const now = this.now();
    const window = periodWindow(period, now);
    const base = { period, ...window, page, pageSize };
    const owner = await this.access.ownerOf(userId);
    if (!owner) return { ...base, ...NEVER_SYNCED, items: [], total: 0 };
    const [campaigns, days, logs] = await Promise.all([
      this.ads.findCampaigns(owner, status),
      this.ads.findAllDays(owner, window),
      this.ads.finishedLogs(owner),
    ]);
    const ranked = rankBySpend(campaigns, days);
    const skip = offsetOf({ page, pageSize });
    return {
      ...base,
      ...freshness(logs, window, now),
      items: ranked.slice(skip, skip + pageSize),
      total: ranked.length,
    };
  }
}
