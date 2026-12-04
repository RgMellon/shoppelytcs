import { DomainError } from '../../../../common/errors/domain.error';
import { ShopeeRequestFailedError } from '../../../../common/errors/shopee.errors';
import { SyncGuard } from '../../../../common/sync/sync-guard';
import { assembleOrder, type OrderOwner } from '../../domain/order';
import {
  coverageOf,
  isBehind,
  jobWindow,
  ordersToRetry,
} from '../../domain/coverage';
import type { OrderRepository } from '../../domain/order.repository';
import type {
  OrderSession,
  OrderSource,
  TimeField,
} from '../../domain/order.source';
import {
  syncStatus,
  type SyncError,
  type SyncLog,
  type SyncTrigger,
} from '../../domain/sync-log';
import {
  lastDays,
  splitWindows,
  type TimeWindow,
} from '../../domain/sync-window';

const DETAIL_CHUNK = 50;
const CONSECUTIVE_FAILURE_LIMIT = 5;

interface Plan {
  trigger: SyncTrigger;
  field: TimeField;
  window: (finished: SyncLog[]) => TimeWindow;
}

interface Walk {
  session: OrderSession;
  owner: OrderOwner;
  ordersFound: number;
  ordersSaved: number;
  errors: SyncError[];
  failuresInARow: number;
  windowFailed: boolean;
  cut: boolean;
}

type Details = Awaited<ReturnType<OrderSession['details']>>;

export class SyncOrdersUseCase {
  private readonly guard = new SyncGuard();

  constructor(
    private readonly orders: OrderRepository,
    private readonly source: OrderSource,
    private readonly now: () => Date = () => new Date(),
  ) {}

  execute(userId: string, days: number) {
    return this.guard.run(userId, async () => {
      const session = await this.source.open(userId);
      await this.catchUp(userId, session);
      return this.sync(userId, session, {
        trigger: 'manual',
        field: 'create_time',
        window: () => lastDays(days, this.now()),
      });
    });
  }

  scheduled(account: OrderOwner) {
    const plan = this.dailyPlan();
    return this.guard.run(account.userId, async () => {
      let session: OrderSession;
      try {
        session = await this.source.open(account.userId);
      } catch (error) {
        await this.recordRefusal(account, plan, error);
        throw error;
      }
      return this.sync(account.userId, session, plan);
    });
  }

  private dailyPlan(): Plan {
    return {
      trigger: 'scheduled',
      field: 'update_time',
      window: (finished) => jobWindow(finished, this.now()),
    };
  }

  private async catchUp(userId: string, session: OrderSession) {
    const owner = { userId, shopId: session.shopId };
    const covered = coverageOf(await this.orders.finishedLogs(owner));
    if (!isBehind(covered, this.now())) return;
    await this.sync(userId, session, this.dailyPlan());
  }

  private async sync(userId: string, session: OrderSession, plan: Plan) {
    const owner = { userId, shopId: session.shopId };
    const finished = await this.orders.finishedLogs(owner);
    const window = plan.window(finished);
    const pending = ordersToRetry(finished);
    const walk: Walk = {
      session,
      owner,
      ordersFound: pending.length,
      ordersSaved: 0,
      errors: [],
      failuresInARow: 0,
      windowFailed: false,
      cut: false,
    };
    const log = await this.start(owner, plan.trigger, window);
    try {
      const orderSns = await this.list(walk, window, plan.field, pending);
      await this.saveOrders(walk, orderSns);
    } catch (error) {
      walk.errors.push(failure(errorCode(error)));
      await this.finish(log.id, walk, false);
      throw error;
    }
    return this.finish(log.id, walk, !walk.cut && !walk.windowFailed);
  }

  private async recordRefusal(owner: OrderOwner, plan: Plan, error: unknown) {
    const finished = await this.orders.finishedLogs(owner);
    const log = await this.start(owner, plan.trigger, plan.window(finished));
    await this.orders.finishLog(log.id, {
      status: 'failed',
      listingComplete: false,
      ordersFound: 0,
      ordersSaved: 0,
      errors: [failure(errorCode(error))],
      finishedAt: this.now(),
    });
  }

  private start(owner: OrderOwner, trigger: SyncTrigger, window: TimeWindow) {
    return this.orders.startLog(owner, {
      trigger,
      syncedFrom: window.from,
      syncedTo: window.to,
      startedAt: this.now(),
    });
  }

  private finish(logId: string, walk: Walk, listingComplete: boolean) {
    return this.orders.finishLog(logId, {
      status: syncStatus(walk.ordersSaved, walk.errors),
      listingComplete,
      ordersFound: walk.ordersFound,
      ordersSaved: walk.ordersSaved,
      errors: walk.errors,
      finishedAt: this.now(),
    });
  }

  private async list(
    walk: Walk,
    window: TimeWindow,
    field: TimeField,
    pending: string[],
  ) {
    const orderSns = new Set<string>(pending);
    for (const part of splitWindows(window)) {
      let cursor: string | null = '';
      while (cursor !== null && !walk.cut) {
        const current: string = cursor;
        const page = await this.call(walk, () =>
          walk.session.listPage(part, field, current),
        );
        if ('failure' in page) {
          walk.windowFailed = true;
          walk.errors.push({
            ...failure(errorCode(page.failure)),
            from: part.from.toISOString(),
            to: part.to.toISOString(),
          });
          break;
        }
        for (const orderSn of page.value.orderSns) orderSns.add(orderSn);
        walk.ordersFound = orderSns.size;
        cursor = page.value.nextCursor;
      }
    }
    return [...orderSns];
  }

  private async saveOrders(walk: Walk, orderSns: string[]) {
    for (let start = 0; start < orderSns.length; start += DETAIL_CHUNK) {
      if (walk.cut) return;
      const chunk = orderSns.slice(start, start + DETAIL_CHUNK);
      const details = await this.call(walk, () => walk.session.details(chunk));
      for (const orderSn of chunk) {
        if ('failure' in details) {
          const code = errorCode(details.failure);
          walk.errors.push({ ...failure(code), orderSn });
          continue;
        }
        await this.saveOrder(walk, orderSn, details.value);
      }
    }
  }

  private async saveOrder(walk: Walk, orderSn: string, details: Details) {
    const draft = details.get(orderSn);
    const order = draft && assembleOrder(draft);
    if (!order) {
      const code = draft ? 'invalid_order' : 'order_missing';
      walk.errors.push({ ...failure(code), orderSn });
      return;
    }
    try {
      await this.orders.saveOrder(walk.owner, order);
    } catch {
      walk.errors.push({ ...failure('save_failed'), orderSn });
      return;
    }
    walk.ordersSaved += 1;
  }

  private async call<T>(
    walk: Walk,
    work: () => Promise<T>,
  ): Promise<{ value: T } | { failure: ShopeeRequestFailedError }> {
    try {
      const value = await work();
      walk.failuresInARow = 0;
      return { value };
    } catch (error) {
      if (!(error instanceof ShopeeRequestFailedError)) throw error;
      walk.failuresInARow += 1;
      walk.cut = walk.failuresInARow === CONSECUTIVE_FAILURE_LIMIT;
      return { failure: error };
    }
  }
}

function failure(code: string): SyncError {
  return { orderSn: null, from: null, to: null, code };
}

function errorCode(error: unknown) {
  if (error instanceof ShopeeRequestFailedError) {
    return error.shopeeError ?? 'no_response';
  }
  return error instanceof DomainError ? error.code : 'internal_error';
}
