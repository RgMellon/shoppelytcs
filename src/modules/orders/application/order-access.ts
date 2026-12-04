import type { OrderOwner } from '../domain/order';

export interface ConnectedShops {
  shopOf(userId: string): Promise<bigint | null>;
}

export class OrderAccess {
  constructor(private readonly shops: ConnectedShops) {}

  async ownerOf(userId: string): Promise<OrderOwner | null> {
    const shopId = await this.shops.shopOf(userId);
    return shopId === null ? null : { userId, shopId };
  }
}
