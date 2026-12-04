import { offsetOf, type PageRequest } from '../../../../common/pagination';
import type { OrderRepository } from '../../domain/order.repository';
import type { SyncLog } from '../../domain/sync-log';
import type { OrderAccess } from '../order-access';

export class ListSyncLogsUseCase {
  constructor(
    private readonly orders: OrderRepository,
    private readonly access: OrderAccess,
  ) {}

  async execute(userId: string, { page, pageSize }: PageRequest) {
    const owner = await this.access.ownerOf(userId);
    const found = owner
      ? await this.orders.findLogs(owner, {
          skip: offsetOf({ page, pageSize }),
          take: pageSize,
        })
      : { logs: [] as SyncLog[], total: 0 };
    return { items: found.logs, page, pageSize, total: found.total };
  }
}
