import {
  ShopeeNotConnectedError,
  ShopeeReconnectRequiredError,
} from '../../../../common/errors/shopee.errors';
import { needsReconnectToSync } from '../../domain/shopee-credential.entity';
import type { ShopeeCredentialRepository } from '../../domain/shopee-credential.repository';

export class CheckSyncAccessUseCase {
  constructor(
    private readonly credentials: ShopeeCredentialRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(userId: string): Promise<void> {
    const credential = await this.credentials.findByUserId(userId);
    if (!credential) throw new ShopeeNotConnectedError();
    if (needsReconnectToSync(credential, this.now())) {
      throw new ShopeeReconnectRequiredError();
    }
  }
}
