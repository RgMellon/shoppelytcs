import { DomainError } from '../../../../common/errors/domain.error';
import type { AdRepository } from '../../domain/ad.repository';
import type { AdSource } from '../../domain/ad.source';
import {
  alertsFreshness,
  alertsWindow,
  campaignAlerts,
  checkBalance,
} from '../../domain/alerts';
import type { AdOwner } from '../../domain/campaign';
import { NEVER_SYNCED } from '../../domain/coverage';
import type { AdAccess } from '../ad-access';

export class GetAlertsUseCase {
  constructor(
    private readonly ads: AdRepository,
    private readonly access: AdAccess,
    private readonly source: AdSource,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(userId: string) {
    const owner = await this.access.ownerOf(userId);
    if (!owner) return { ...NEVER_SYNCED, balanceChecked: false, items: [] };
    const now = this.now();
    const window = alertsWindow(now);
    const [campaigns, days, logs] = await Promise.all([
      this.ads.findCampaigns(owner),
      this.ads.findAllDays(owner, window),
      this.ads.finishedLogs(owner),
    ]);
    const balance = await this.balanceOf(owner);
    const checked =
      balance === null
        ? { checked: false, alert: null }
        : checkBalance(balance, days, logs, now);
    return {
      ...alertsFreshness(campaigns, logs, now),
      balanceChecked: checked.checked,
      items: [
        ...(checked.alert ? [checked.alert] : []),
        ...campaignAlerts(campaigns, days, now),
      ],
    };
  }

  private async balanceOf({ userId, shopId }: AdOwner) {
    try {
      const session = await this.source.open(userId);
      if (session.shopId !== shopId) return null;
      return (await session.balance()).balance;
    } catch (error) {
      if (error instanceof DomainError) return null;
      throw error;
    }
  }
}
