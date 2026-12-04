import {
  ShopeeReconnectRequiredError,
  ShopeeRequestFailedError,
  ShopeeShopChangedError,
} from '../../../../common/errors/shopee.errors';
import { SyncAlreadyRunningError } from '../../../../common/errors/sync.errors';
import { MemoryOrders } from '../../../../../test/support/memory-orders';
import type { DraftOrder } from '../../domain/order';
import type { OrderSession, OrderSource } from '../../domain/order.source';
import { SyncOrdersUseCase } from './sync-orders.use-case';

const now = new Date('2026-12-04T15:00:00Z');

function draft(orderSn: string): DraftOrder {
  return {
    orderSn,
    status: 'SHIPPED',
    totalAmount: null,
    buyerPaidAmount: null,
    payTime: null,
    createTime: now,
    updateTime: now,
    items: [
      {
        itemId: '1',
        modelId: '2',
        itemName: null,
        modelName: null,
        quantity: 1,
        discountedPrice: 10,
        originalPrice: null,
        promotionType: null,
        promotionGroupId: null,
      },
    ],
  };
}

const down = () => Promise.reject(new ShopeeRequestFailedError('error_server'));

function setup(session: Partial<OrderSession>, clock = () => now) {
  const orders = new MemoryOrders();
  const full: OrderSession = {
    shopId: 55n,
    listPage: () => Promise.resolve({ orderSns: [], nextCursor: null }),
    details: (sns) =>
      Promise.resolve(new Map(sns.map((sn) => [sn, draft(sn)]))),
    ...session,
  };
  const source: OrderSource = { open: () => Promise.resolve(full) };
  return { orders, sync: new SyncOrdersUseCase(orders, source, clock) };
}

const many = (count: number) =>
  Array.from({ length: count }, (_, index) => `SN${index}`);

describe('SyncOrdersUseCase', () => {
  it('keeps the other windows when one window cannot be listed', async () => {
    let window = 0;
    const { sync, orders } = setup({
      listPage: () => {
        window += 1;
        if (window === 2) return down();
        return Promise.resolve({ orderSns: [`W${window}`], nextCursor: null });
      },
    });

    const log = await sync.execute('u', 45);

    expect(orders.saved.map((order) => order.orderSn)).toEqual(['W1', 'W3']);
    expect(log).toMatchObject({ status: 'partial', listingComplete: false });
    expect(log.errors).toEqual([
      {
        orderSn: null,
        from: '2026-11-04T15:00:00.000Z',
        to: '2026-11-19T15:00:00.000Z',
        code: 'error_server',
      },
    ]);
  });

  it('keeps the orders listed before a later page fails', async () => {
    const { sync, orders } = setup({
      listPage: (_, __, cursor) =>
        cursor ? down() : Promise.resolve({ orderSns: ['A'], nextCursor: '1' }),
    });

    await sync.execute('u', 7);

    expect(orders.saved.map((order) => order.orderSn)).toEqual(['A']);
  });

  it('names every order of a failed detail call and saves the rest', async () => {
    let chunk = 0;
    const { sync } = setup({
      listPage: () => Promise.resolve({ orderSns: many(60), nextCursor: null }),
      details: (sns) => {
        chunk += 1;
        if (chunk === 1) return down();
        return Promise.resolve(
          new Map(sns.slice(1).map((sn) => [sn, draft(sn)])),
        );
      },
    });

    const log = await sync.execute('u', 7);

    expect(log).toMatchObject({
      status: 'partial',
      listingComplete: true,
      ordersFound: 60,
      ordersSaved: 9,
    });
    expect(log.errors).toHaveLength(51);
    expect(log.errors.at(-1)).toMatchObject({
      orderSn: 'SN50',
      code: 'order_missing',
    });
  });

  it('is failed when nothing was saved and something went wrong', async () => {
    const { sync } = setup({ listPage: down });

    expect(await sync.execute('u', 7)).toMatchObject({ status: 'failed' });
  });

  it('stops after five calls failing in a row', async () => {
    let calls = 0;
    const { sync } = setup({
      listPage: () => {
        calls += 1;
        return down();
      },
    });

    const log = await sync.execute('u', 90);

    expect(calls).toBe(5);
    expect(log).toMatchObject({ status: 'failed', listingComplete: false });
  });

  it('counts failures again after a success', async () => {
    let calls = 0;
    const { sync } = setup({
      listPage: () => {
        calls += 1;
        return calls === 5
          ? Promise.resolve({ orderSns: [], nextCursor: null })
          : down();
      },
    });

    await sync.execute('u', 90);

    expect(calls).toBe(6);
  });

  it('closes the log and stops when the shop changes midway', async () => {
    let chunk = 0;
    const { sync, orders } = setup({
      listPage: () =>
        Promise.resolve({ orderSns: many(120), nextCursor: null }),
      details: (sns) => {
        chunk += 1;
        if (chunk === 2) return Promise.reject(new ShopeeShopChangedError());
        return Promise.resolve(new Map(sns.map((sn) => [sn, draft(sn)])));
      },
    });

    await expect(sync.execute('u', 7)).rejects.toThrow(ShopeeShopChangedError);

    expect(chunk).toBe(2);
    expect(orders.saved).toHaveLength(50);
    expect(orders.logs[0]).toMatchObject({
      status: 'partial',
      listingComplete: false,
      finishedAt: now,
      errors: [{ code: 'shopee_shop_changed' }],
    });
  });

  it('opens the log before the first call to Shopee', async () => {
    const seen: unknown[] = [];
    const { sync, orders } = setup({
      listPage: () => {
        seen.push({ ...orders.logs[0] });
        return Promise.resolve({ orderSns: [], nextCursor: null });
      },
    });

    await sync.execute('u', 7);

    expect(seen).toMatchObject([{ status: null, finishedAt: null }]);
  });

  it('runs one sync per user at a time', async () => {
    const { sync } = setup({});

    const first = sync.execute('u', 7);

    await expect(sync.execute('u', 7)).rejects.toThrow(SyncAlreadyRunningError);
    await expect(sync.execute('other', 7)).resolves.toBeDefined();
    await first;
  });

  it('asks again for the orders that failed, even if no longer listed', async () => {
    let good = false;
    const asked: string[][] = [];
    const { sync } = setup({
      listPage: () =>
        Promise.resolve({ orderSns: good ? [] : ['A'], nextCursor: null }),
      details: (sns) => {
        asked.push(sns);
        return Promise.resolve(
          new Map(good ? sns.map((sn) => [sn, draft(sn)]) : []),
        );
      },
    });
    await sync.execute('u', 7);
    good = true;

    const second = await sync.execute('u', 7);
    await sync.execute('u', 7);

    expect(second).toMatchObject({
      ordersFound: 1,
      ordersSaved: 1,
      errors: [],
    });
    expect(asked).toEqual([['A'], ['A']]);
  });

  it('asks the job for changes from D-7 to D-1', async () => {
    const asked: unknown[] = [];
    const { sync } = setup({
      listPage: (window, field) => {
        asked.push([window.from.toISOString(), window.to.toISOString(), field]);
        return Promise.resolve({ orderSns: [], nextCursor: null });
      },
    });

    const log = await sync.scheduled({ userId: 'u', shopId: 55n });

    expect(log.trigger).toBe('scheduled');
    expect(asked).toEqual([
      ['2026-11-27T03:00:00.000Z', '2026-12-04T02:59:59.000Z', 'update_time'],
    ]);
  });

  it('catches up on the missed days before a manual sync', async () => {
    let time = new Date('2026-12-01T15:00:00Z');
    const asked: unknown[] = [];
    const { sync, orders } = setup(
      {
        listPage: (window, field) => {
          asked.push([window.from.toISOString(), field]);
          return Promise.resolve({ orderSns: [], nextCursor: null });
        },
      },
      () => time,
    );
    await sync.execute('u', 7);
    time = now;
    asked.length = 0;

    const log = await sync.execute('u', 7);

    expect(asked).toEqual([
      ['2026-11-27T03:00:00.000Z', 'update_time'],
      ['2026-11-27T15:00:00.000Z', 'create_time'],
    ]);
    expect(log.trigger).toBe('manual');
    expect(orders.logs.map((entry) => entry.trigger)).toEqual([
      'manual',
      'scheduled',
      'manual',
    ]);
  });

  it('has nothing to catch up on before the first sync or after one today', async () => {
    const asked: string[] = [];
    const { sync } = setup({
      listPage: (_, field) => {
        asked.push(field);
        return Promise.resolve({ orderSns: [], nextCursor: null });
      },
    });

    await sync.execute('u', 7);
    await sync.execute('u', 7);

    expect(asked).toEqual(['create_time', 'create_time']);
  });

  it('logs the job of a shop that cannot be used', async () => {
    const orders = new MemoryOrders();
    const source: OrderSource = {
      open: () => Promise.reject(new ShopeeReconnectRequiredError()),
    };
    const sync = new SyncOrdersUseCase(orders, source, () => now);

    await expect(sync.scheduled({ userId: 'u', shopId: 55n })).rejects.toThrow(
      ShopeeReconnectRequiredError,
    );
    await expect(sync.execute('u', 7)).rejects.toThrow(
      ShopeeReconnectRequiredError,
    );

    expect(orders.logs).toMatchObject([
      {
        trigger: 'scheduled',
        status: 'failed',
        errors: [{ code: 'shopee_reconnect_required' }],
      },
    ]);
  });

  it('keeps going when one order cannot be saved', async () => {
    const { sync, orders } = setup({
      listPage: () =>
        Promise.resolve({ orderSns: ['A', 'B', 'C'], nextCursor: null }),
    });
    const save = orders.saveOrder.bind(orders);
    orders.saveOrder = (owner, order) =>
      order.orderSn === 'B'
        ? Promise.reject(new Error('refused'))
        : save(owner, order);

    const log = await sync.execute('u', 7);

    expect(orders.saved.map((order) => order.orderSn)).toEqual(['A', 'C']);
    expect(log).toMatchObject({
      status: 'partial',
      listingComplete: true,
      ordersSaved: 2,
      errors: [{ orderSn: 'B', code: 'save_failed' }],
    });
  });
});
