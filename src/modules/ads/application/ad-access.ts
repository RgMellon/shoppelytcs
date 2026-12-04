import type { AdOwner } from '../domain/campaign';

export interface ConnectedShops {
  shopOf(userId: string): Promise<bigint | null>;
}

export class AdAccess {
  constructor(private readonly shops: ConnectedShops) {}

  async ownerOf(userId: string): Promise<AdOwner | null> {
    const shopId = await this.shops.shopOf(userId);
    return shopId === null ? null : { userId, shopId };
  }
}
