import { coverageOf, isComplete, ordersToRetry } from '../../domain/coverage';
import type { OrderRepository } from '../../domain/order.repository';
import {
  periodRange,
  SALE_STATUSES,
  summarize,
  type Period,
} from '../../domain/sales-summary';
import type { OrderAccess } from '../order-access';

export class SummarizeSalesUseCase {
  constructor(
    private readonly orders: OrderRepository,
    private readonly access: OrderAccess,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(userId: string, period: Period) {
    const now = this.now();
    const range = periodRange(period, now);
    const owner = await this.access.ownerOf(userId);
    const [sold, logs] = owner
      ? await Promise.all([
          this.orders.findCreatedWithin(owner, range, SALE_STATUSES),
          this.orders.finishedLogs(owner),
        ])
      : [[], []];
    const coverage = coverageOf(logs);
    return {
      period,
      ...range,
      coveredFrom: coverage?.from ?? null,
      lastSyncedAt: coverage?.to ?? null,
      complete: isComplete(coverage, range.from, now),
      failedOrders: ordersToRetry(logs).length,
      ...summarize(sold),
    };
  }
}
