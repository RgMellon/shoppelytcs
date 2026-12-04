import { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { PrismaService } from '../src/common/prisma/prisma.service';
import type { OrderDto } from '../src/modules/orders/interface/dto/order.dto';
import type { SyncLogDto } from '../src/modules/orders/interface/dto/sync-log.dto';
import { createApp, resetDatabase, resetThrottle } from './support/app';
import { daysAgo, FakeOrders, type FakeOrder } from './support/fake-orders';
import { FakeShopee } from './support/fake-shopee';
import { ordersClient } from './support/orders-app';

const sale: FakeOrder = {
  sn: '261201AAA',
  status: 'SHIPPED',
  createdAt: daysAgo(3),
  updatedAt: daysAgo(2),
  items: [
    { itemId: 100, modelId: 11, quantity: 2, price: 29.9 },
    { itemId: 100, modelId: 11, quantity: 1, price: 0 },
  ],
};

interface Logs {
  items: SyncLogDto[];
  total: number;
}

describe('Orders resync (e2e)', () => {
  let app: INestApplication<App>;
  const shopee = new FakeShopee();
  const orders = new FakeOrders();
  let client: ReturnType<typeof ordersClient>;

  beforeAll(async () => {
    await shopee.start();
    app = await createApp();
    client = ordersClient(app, shopee, orders);
  });
  afterAll(async () => {
    await app.close();
    await shopee.stop();
  });
  beforeEach(async () => {
    await resetDatabase(app);
    resetThrottle(app);
    shopee.calls = [];
    orders.orders = [sale];
    orders.failing = () => false;
    orders.delayMs = 0;
  });

  const counts = async () => {
    const prisma = app.get(PrismaService);
    return [await prisma.order.count(), await prisma.orderItem.count()];
  };
  const stored = (bearer: string) =>
    client.body<OrderDto>(client.get(bearer, `/orders/${sale.sn}`));

  it('updates the same order without duplicating it', async () => {
    const { bearer } = await client.connected();
    await client.sync(bearer).expect(200);
    orders.orders = [{ ...sale, status: 'COMPLETED', updatedAt: daysAgo(1) }];

    await client.sync(bearer).expect(200);

    expect(await counts()).toEqual([1, 2]);
    expect((await stored(bearer)).status).toBe('COMPLETED');
  });

  it('does not let an older answer overwrite a newer order', async () => {
    const { bearer } = await client.connected();
    await client.sync(bearer).expect(200);
    orders.orders = [
      {
        ...sale,
        status: 'UNPAID',
        updatedAt: daysAgo(2.5),
        items: [sale.items[0]],
      },
    ];

    await client.sync(bearer).expect(200);

    expect((await stored(bearer)).status).toBe('SHIPPED');
    expect(await counts()).toEqual([1, 2]);
  });

  it('saves the other orders when the database refuses one', async () => {
    const bad = {
      ...sale,
      sn: 'BAD',
      items: [{ ...sale.items[0], name: 'a\u0000b' }],
    };
    orders.orders = [sale, bad, { ...sale, sn: 'LAST' }];
    const { bearer } = await client.connected();

    const log = await client.body<SyncLogDto>(client.sync(bearer));

    expect(log).toMatchObject({
      status: 'partial',
      ordersSaved: 2,
      errors: [{ orderSn: 'BAD', code: 'save_failed' }],
    });
  });

  it('keeps an order that Shopee no longer shows', async () => {
    const { bearer } = await client.connected();
    await client.sync(bearer).expect(200);
    orders.orders = [];

    await client.sync(bearer).expect(200);

    expect(await counts()).toEqual([1, 2]);
  });

  it('lists the sync history, newest first, one page at a time', async () => {
    const { bearer } = await client.connected();
    await client.sync(bearer, { days: 7 }).expect(200);
    orders.orders = [];
    await client.sync(bearer, { days: 30 }).expect(200);

    const page = await client.body<Logs>(
      client.get(bearer, '/orders/sync/logs?pageSize=1'),
    );

    expect(page).toMatchObject({ page: 1, pageSize: 1, total: 2 });
    expect(page.items.map((log) => log.ordersFound)).toEqual([0]);
    await client.get(bearer, '/orders/sync/logs?pageSize=101').expect(400);
  });

  it('shows no history of another account', async () => {
    const ana = await client.connected();
    await client.sync(ana.bearer).expect(200);
    const bia = await client.connected('bia@loja.com', 77);

    const page = await client.body<Logs>(
      client.get(bia.bearer, '/orders/sync/logs'),
    );

    expect(page).toMatchObject({ items: [], total: 0 });
    await client.get(bia.bearer, `/orders/${sale.sn}`).expect(404);
  });

  it('refuses a second sync while one runs', async () => {
    const { bearer } = await client.connected();
    orders.delayMs = 300;

    const [first, second] = await Promise.all([
      client.sync(bearer),
      client.sync(bearer),
    ]);

    expect([first.status, second.status].sort()).toEqual([200, 409]);
  });

  it('retries a failing page and logs it without the signed url', async () => {
    orders.failing = (call) => call.path.endsWith('get_order_list');
    const { bearer } = await client.connected();

    const log = await client.body<SyncLogDto>(client.sync(bearer, { days: 7 }));

    expect(shopee.calls).toHaveLength(3);
    expect(log).toMatchObject({
      status: 'failed',
      listingComplete: false,
      errors: [{ orderSn: null, code: 'error_server' }],
    });
    expect(JSON.stringify(log)).not.toMatch(/sign|access_token|partner/);
  });
});
