import { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import type { App } from 'supertest/types';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { SyncDueOrdersUseCase } from '../src/modules/orders/application/use-cases/sync-due-orders.use-case';
import type { OrderDto } from '../src/modules/orders/interface/dto/order.dto';
import type { SyncLogDto } from '../src/modules/orders/interface/dto/sync-log.dto';
import { createApp, resetDatabase, resetThrottle } from './support/app';
import { daysAgo, FakeOrders, type FakeOrder } from './support/fake-orders';
import { FakeShopee, tokens } from './support/fake-shopee';
import { ordersClient } from './support/orders-app';

const oldSale: FakeOrder = {
  sn: 'OLD40',
  status: 'SHIPPED',
  createdAt: daysAgo(40),
  items: [{ itemId: 100, modelId: 11, quantity: 1, price: 10 }],
};

interface Logs {
  items: SyncLogDto[];
}

describe('Orders daily job (e2e)', () => {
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
    orders.orders = [oldSale];
    orders.failing = () => false;
    orders.delayMs = 0;
  });

  const job = () => app.get(SyncDueOrdersUseCase, { strict: false }).execute();
  const logs = (bearer: string) =>
    client.body<Logs>(client.get(bearer, '/orders/sync/logs'));

  it('is scheduled for 02:00 in Sao Paulo', () => {
    const cron = app
      .get(SchedulerRegistry, { strict: false })
      .getCronJob('orders-daily-sync');

    expect(cron.cronTime.source).toBe('0 2 * * *');
    expect(cron.cronTime.timeZone).toBe('America/Sao_Paulo');
  });

  it('picks up the cancellation of an order created long ago', async () => {
    const { bearer } = await client.connected();
    await client.sync(bearer, { days: 90 }).expect(200);
    orders.orders = [
      { ...oldSale, status: 'CANCELLED', updatedAt: daysAgo(2) },
    ];

    await job();

    const order = await client.body<OrderDto>(
      client.get(bearer, '/orders/OLD40'),
    );
    expect(order.status).toBe('CANCELLED');
    expect((await logs(bearer)).items[0]).toMatchObject({
      trigger: 'scheduled',
      status: 'success',
      ordersSaved: 1,
    });
  });

  it('recovers the missed days when the user syncs by hand', async () => {
    const sale: FakeOrder = { ...oldSale, sn: 'OLD8', createdAt: daysAgo(8) };
    orders.orders = [sale];
    const { bearer } = await client.connected();
    await client.sync(bearer, { days: 10 }).expect(200);
    await ageLogs(3);
    orders.orders = [{ ...sale, status: 'CANCELLED', updatedAt: daysAgo(2) }];

    await client.sync(bearer, { days: 7 }).expect(200);

    const order = await client.body<OrderDto>(
      client.get(bearer, '/orders/OLD8'),
    );
    expect(order.status).toBe('CANCELLED');
    expect(
      await client.body(client.get(bearer, '/orders/summary?period=7d')),
    ).toMatchObject({ complete: true });
    expect((await logs(bearer)).items).toMatchObject([
      { trigger: 'manual' },
      { trigger: 'scheduled', status: 'success' },
      { trigger: 'manual' },
    ]);
  });

  async function ageLogs(days: number) {
    const prisma = app.get(PrismaService);
    const earlier = (date: Date) =>
      new Date(date.getTime() - days * 86_400_000);
    for (const log of await prisma.orderSyncLog.findMany()) {
      await prisma.orderSyncLog.update({
        where: { id: log.id },
        data: {
          syncedFrom: earlier(log.syncedFrom),
          syncedTo: earlier(log.syncedTo),
          createdAt: earlier(log.createdAt),
          finishedAt: log.finishedAt && earlier(log.finishedAt),
        },
      });
    }
  }

  it('logs the account that must reconnect and goes on to the next', async () => {
    const ana = await client.connected();
    const bia = await client.connected('bia@loja.com', 77);
    await app.get(PrismaService).shopeeCredential.update({
      where: { userId: ana.userId },
      data: { expiresAt: daysAgo(1), refreshFailedAt: daysAgo(1) },
    });
    shopee.answer = (call) =>
      call.path.startsWith('/api/v2/auth/')
        ? tokens(2, 77)
        : orders.answer(call);
    shopee.calls = [];

    await job();

    expect((await logs(ana.bearer)).items).toMatchObject([
      { status: 'failed', errors: [{ code: 'shopee_reconnect_required' }] },
    ]);
    expect((await logs(bia.bearer)).items).toMatchObject([
      { trigger: 'scheduled', status: 'success' },
    ]);
    expect(new Set(shopee.calls.map((call) => call.query.shop_id))).toEqual(
      new Set(['77']),
    );
  });
});
