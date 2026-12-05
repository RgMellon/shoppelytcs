import type { AdOwner } from '../../domain/campaign';
import type { SyncAdsUseCase } from './sync-ads.use-case';

export interface ShopAccounts {
  connectedShops(): Promise<AdOwner[]>;
}

export class SyncDueAdsUseCase {
  private running = false;

  constructor(
    private readonly accounts: ShopAccounts,
    private readonly sync: Pick<SyncAdsUseCase, 'scheduled'>,
    private readonly onFailure: (userId: string, error: unknown) => void,
  ) {}

  async execute() {
    if (this.running) return;
    this.running = true;
    try {
      for (const account of await this.accounts.connectedShops()) {
        try {
          await this.sync.scheduled(account);
        } catch (error) {
          this.onFailure(account.userId, error);
        }
      }
    } finally {
      this.running = false;
    }
  }
}
