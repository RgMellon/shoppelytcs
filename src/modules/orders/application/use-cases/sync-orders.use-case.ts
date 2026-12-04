import { SyncGuard } from '../../../../common/sync/sync-guard';
import { assembleOrder, type OrderOwner } from '../../domain/order';
import type { OrderRepository } from '../../domain/order.repository';
import type {
  OrderSession,
  OrderSource,
  TimeField,
} from '../../domain/order.source';
import { syncStatus, type SyncError } from '../../domain/sync-log';
import {
  lastDays,
  splitWindows,
  type TimeWindow,
} from '../../domain/sync-window';

const DETAIL_CHUNK = 50;

interface Walk {
  session: OrderSession;
  owner: OrderOwner;
  ordersFound: number;
  ordersSaved: number;
  errors: SyncError[];
}

export class SyncOrdersUseCase {
  private readonly guard = new SyncGuard();

  constructor(
    private readonly orders: OrderRepository,
    private readonly source: OrderSource,
    private readonly now: () => Date = () => new Date(),
  ) {}

  execute(userId: string, days: number) {
    return this.guard.run(userId, () =>
      this.sync(userId, lastDays(days, this.now()), 'create_time'),
    );
  }

  private async sync(userId: string, window: TimeWindow, field: TimeField) {
    const session = await this.source.open(userId);
    const walk: Walk = {
      session,
      owner: { userId, shopId: session.shopId },
      ordersFound: 0,
      ordersSaved: 0,
      errors: [],
    };
    const log = await this.orders.startLog(walk.owner, {
      trigger: 'manual',
      syncedFrom: window.from,
      syncedTo: window.to,
      startedAt: this.now(),
    });
    const orderSns = await this.list(walk, window, field);
    await this.saveOrders(walk, orderSns);
    return this.orders.finishLog(log.id, {
      status: syncStatus(walk.ordersSaved, walk.errors),
      listingComplete: true,
      ordersFound: walk.ordersFound,
      ordersSaved: walk.ordersSaved,
      errors: walk.errors,
      finishedAt: this.now(),
    });
  }

  private async list(walk: Walk, window: TimeWindow, field: TimeField) {
    const orderSns = new Set<string>();
    for (const part of splitWindows(window)) {
      let cursor: string | null = '';
      while (cursor !== null) {
        const page = await walk.session.listPage(part, field, cursor);
        for (const orderSn of page.orderSns) orderSns.add(orderSn);
        cursor = page.nextCursor;
      }
    }
    walk.ordersFound = orderSns.size;
    return [...orderSns];
  }

  private async saveOrders(walk: Walk, orderSns: string[]) {
    for (let start = 0; start < orderSns.length; start += DETAIL_CHUNK) {
      const chunk = orderSns.slice(start, start + DETAIL_CHUNK);
      const details = await walk.session.details(chunk);
      for (const orderSn of chunk) {
        await this.saveOrder(walk, orderSn, details);
      }
    }
  }

  private async saveOrder(
    walk: Walk,
    orderSn: string,
    details: Awaited<ReturnType<OrderSession['details']>>,
  ) {
    const draft = details.get(orderSn);
    const order = draft && assembleOrder(draft);
    if (!order) {
      const code = draft ? 'invalid_order' : 'order_missing';
      walk.errors.push({ orderSn, from: null, to: null, code });
      return;
    }
    await this.orders.saveOrder(walk.owner, order);
    walk.ordersSaved += 1;
  }
}
