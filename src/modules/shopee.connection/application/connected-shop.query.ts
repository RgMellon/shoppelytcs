import type { ShopeeCredentialRepository } from '../domain/shopee-credential.repository';

export class ConnectedShopQuery {
  constructor(private readonly credentials: ShopeeCredentialRepository) {}

  connectedShops() {
    return this.credentials.listShops();
  }

  async shopOf(userId: string): Promise<bigint | null> {
    const credential = await this.credentials.findByUserId(userId);
    return credential?.shopId ?? null;
  }
}
