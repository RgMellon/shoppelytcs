import type { AdRepository } from '../../domain/ad.repository';
import { freshness, NEVER_SYNCED } from '../../domain/coverage';
import { healthOf, totalsOf } from '../../domain/metrics';
import { periodWindow, type Period } from '../../domain/period';
import type { AdAccess } from '../ad-access';

export class SummarizeAdsUseCase {
  constructor(
    private readonly ads: AdRepository,
    private readonly access: AdAccess,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(userId: string, period: Period) {
    const now = this.now();
    const window = periodWindow(period, now);
    const owner = await this.access.ownerOf(userId);
    const [days, logs] = owner
      ? await Promise.all([
          this.ads.findAllDays(owner, window),
          this.ads.finishedLogs(owner),
        ])
      : [[], []];
    return {
      period,
      ...window,
      ...(owner ? freshness(logs, window, now) : NEVER_SYNCED),
      ...healthOf(totalsOf(days)),
    };
  }
}
