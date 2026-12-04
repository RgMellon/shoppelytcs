import { OrderNotFoundError } from '../../../../common/errors/orders.errors';
import type { OrderRepository } from '../../domain/order.repository';
import type { OrderAccess } from '../order-access';

export class GetOrderUseCase {
  constructor(
    private readonly orders: OrderRepository,
    private readonly access: OrderAccess,
  ) {}

  async execute(userId: string, orderSn: string) {
    const owner = await this.access.ownerOf(userId);
    const order = owner && (await this.orders.findOrder(owner, orderSn));
    if (!order) throw new OrderNotFoundError();
    return order;
  }
}
