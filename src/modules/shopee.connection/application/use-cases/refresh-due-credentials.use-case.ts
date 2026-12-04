import {
  AUTO_REFRESH_WINDOW_MS,
  isDueForAutoRefresh,
} from '../../domain/shopee-credential.entity';
import type { ShopeeCredentialRepository } from '../../domain/shopee-credential.repository';
import type { RefreshCredentialUseCase } from './refresh-credential.use-case';

export class RefreshDueCredentialsUseCase {
  private running = false;

  constructor(
    private readonly credentials: ShopeeCredentialRepository,
    private readonly refresh: RefreshCredentialUseCase,
    private readonly onFailure: (userId: string, error: unknown) => void,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** One credential at a time; a round still running is not doubled. */
  async execute(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const limit = new Date(this.now().getTime() + AUTO_REFRESH_WINDOW_MS);
      const candidates = await this.credentials.listExpiringBefore(limit);
      for (const candidate of candidates) {
        if (this.refresh.isStopping) return;
        if (!isDueForAutoRefresh(candidate, this.now())) continue;
        try {
          await this.refresh.execute(candidate.userId, {
            onlyIf: (current) => isDueForAutoRefresh(current, this.now()),
          });
        } catch (error) {
          this.onFailure(candidate.userId, error);
        }
      }
    } finally {
      this.running = false;
    }
  }
}
