import { coverageOf, isComplete, ordersToRetry } from '../../domain/coverage';
import type { OrderRepository } from '../../domain/order.repository';
import { SALE_STATUSES } from '../../domain/sales-summary';
import type { TimeWindow } from '../../domain/sync-window';
import type { OrderAccess } from '../order-access';

export class ReadSalesUseCase {
  constructor(
    private readonly orders: OrderRepository,
    private readonly access: OrderAccess,
  ) {}

  async execute(userId: string, window: TimeWindow, now: Date) {
    const owner = await this.access.ownerOf(userId);
    const [sold, logs] = owner
      ? await Promise.all([
          this.orders.findCreatedWithin(owner, window, SALE_STATUSES),
          this.orders.finishedLogs(owner),
        ])
      : [[], []];
    const coverage = coverageOf(logs);
    const reachesYesterday =
      !!coverage && isComplete(coverage, coverage.from, now);
    return {
      coveredFrom: reachesYesterday ? coverage.from : null,
      syncedAt: coverage?.to ?? null,
      failedOrders: ordersToRetry(logs).length,
      items: sold
        .sort((a, b) => b.createTime.getTime() - a.createTime.getTime())
        .flatMap((order) =>
          order.items.map((item) => ({
            itemId: item.itemId,
            modelId: item.modelId,
            itemName: item.itemName,
            modelName: item.modelName,
            quantity: item.quantity,
            price: item.discountedPrice,
            originalPrice: item.originalPrice,
            promotionType: item.promotionType,
            soldAt: order.createTime,
          })),
        ),
    };
  }
}
