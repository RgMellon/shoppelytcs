import {
  connectionStatus,
  type ConnectionStatus,
} from '../../domain/shopee-credential.entity';
import type { ShopeeCredentialRepository } from '../../domain/shopee-credential.repository';

export class GetConnectionStatusUseCase {
  constructor(private readonly credentials: ShopeeCredentialRepository) {}

  async execute(userId: string): Promise<ConnectionStatus> {
    return connectionStatus(await this.credentials.findByUserId(userId));
  }
}
