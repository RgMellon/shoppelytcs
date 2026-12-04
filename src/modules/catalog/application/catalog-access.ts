import type { CatalogOwner } from '../domain/product';

export interface ConnectedShops {
  shopOf(userId: string): Promise<bigint | null>;
}

export class CatalogAccess {
  constructor(private readonly shops: ConnectedShops) {}

  async ownerOf(userId: string): Promise<CatalogOwner | null> {
    const shopId = await this.shops.shopOf(userId);
    return shopId === null ? null : { userId, shopId };
  }
}
