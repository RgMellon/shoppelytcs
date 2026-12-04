import type { Order, OrderOwner } from '../../src/modules/orders/domain/order';
import type {
  OrderRepository,
  Slice,
} from '../../src/modules/orders/domain/order.repository';
import type {
  NewSyncLog,
  SyncLog,
  SyncResult,
} from '../../src/modules/orders/domain/sync-log';

export class MemoryOrders implements OrderRepository {
  readonly saved: Order[] = [];
  readonly logs: SyncLog[] = [];

  saveOrder(_: OrderOwner, order: Order) {
    this.saved.push(order);
    return Promise.resolve();
  }

  findOrder(_: OrderOwner, orderSn: string) {
    return Promise.resolve(
      this.saved.find((order) => order.orderSn === orderSn) ?? null,
    );
  }

  startLog(_: OrderOwner, log: NewSyncLog) {
    const created: SyncLog = {
      ...log,
      id: String(this.logs.length),
      status: null,
      listingComplete: false,
      ordersFound: 0,
      ordersSaved: 0,
      errors: [],
      finishedAt: null,
    };
    this.logs.push(created);
    return Promise.resolve({ ...created });
  }

  finishLog(id: string, result: SyncResult) {
    const log = Object.assign(this.logs[Number(id)], result);
    return Promise.resolve({ ...log });
  }

  findOrders() {
    return Promise.resolve({ orders: this.saved, total: this.saved.length });
  }

  findCreatedWithin() {
    return Promise.resolve(this.saved);
  }

  finishedLogs() {
    return Promise.resolve(this.logs.filter((log) => log.finishedAt));
  }

  findLogs(_: OrderOwner, { skip, take }: Slice) {
    const logs = [...this.logs].reverse().slice(skip, skip + take);
    return Promise.resolve({ logs, total: this.logs.length });
  }
}
