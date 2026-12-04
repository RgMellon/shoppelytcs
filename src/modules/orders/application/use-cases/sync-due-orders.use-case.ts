import type { OrderOwner } from '../../domain/order';
import type { SyncOrdersUseCase } from './sync-orders.use-case';

export interface ShopAccounts {
  connectedShops(): Promise<OrderOwner[]>;
}

export class SyncDueOrdersUseCase {
  private running = false;

  constructor(
    private readonly accounts: ShopAccounts,
    private readonly sync: Pick<SyncOrdersUseCase, 'scheduled'>,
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
