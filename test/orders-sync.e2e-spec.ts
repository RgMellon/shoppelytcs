import { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { PrismaService } from '../src/common/prisma/prisma.service';
import type { Pacer } from '../src/common/shopee/pacer';
import { SHOPEE_PACER } from '../src/common/shopee/pacer.module';
import { createApp, resetDatabase, resetThrottle, signUp } from './support/app';
import { daysAgo, FakeOrders, type FakeOrder } from './support/fake-orders';
import { FakeShopee } from './support/fake-shopee';
import { ordersClient } from './support/orders-app';
import type { SyncLogDto } from '../src/modules/orders/interface/dto/sync-log.dto';

const sale: FakeOrder = {
  sn: '261201AAA',
  status: 'SHIPPED',
  createdAt: daysAgo(2),
  total: 71.8,
  items: [{ itemId: 100, modelId: 11, quantity: 2, price: 29.9 }],
};

describe('Orders sync (e2e)', () => {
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
    shopee.answer = orders.answer;
    orders.orders = [sale];
    orders.failing = () => false;
    orders.delayMs = 0;
  });

  it('imports an order with its items and nothing about the buyer', async () => {
    const { bearer } = await client.connected();

    const log = await client.body<SyncLogDto>(client.sync(bearer));

    expect(log).toMatchObject({
      trigger: 'manual',
      status: 'success',
      listingComplete: true,
      ordersFound: 1,
      ordersSaved: 1,
      errors: [],
    });
    expect(Date.parse(log.syncedTo) - Date.parse(log.syncedFrom)).toBe(
      30 * 86_400_000,
    );
    const order = await client.body<object>(
      client.get(bearer, '/orders/261201AAA'),
    );
    expect(order).toEqual({
      orderSn: '261201AAA',
      status: 'SHIPPED',
      totalAmount: 71.8,
      buyerPaidAmount: null,
      createTime: sale.createdAt.toISOString(),
      payTime: null,
      updateTime: sale.createdAt.toISOString(),
      items: [
        {
          itemId: '100',
          modelId: '11',
          itemName: 'Vaso',
          modelName: 'Preto',
          quantity: 2,
          discountedPrice: 29.9,
          originalPrice: 34.9,
          promotionType: null,
          promotionGroupId: null,
        },
      ],
    });
    expect(JSON.stringify([log, order])).not.toContain('comprador-secreto');
  });

  it('calls only the two read endpoints, at the shared pace', async () => {
    const { bearer } = await client.connected();
    const waits = jest.spyOn(
      app.get<Pacer>(SHOPEE_PACER, { strict: false }),
      'wait',
    );

    await client.sync(bearer, { days: 30 }).expect(200);

    expect(shopee.calls.map((call) => [call.method, call.path])).toEqual([
      ['GET', '/api/v2/order/get_order_list'],
      ['GET', '/api/v2/order/get_order_list'],
      ['GET', '/api/v2/order/get_order_detail'],
    ]);
    expect(shopee.calls[0].query).toMatchObject({
      time_range_field: 'create_time',
      page_size: '100',
      response_optional_fields: 'order_status',
    });
    expect(shopee.calls[2].query.response_optional_fields).toBe(
      'item_list,pay_time,total_amount,buyer_paid_amount',
    );
    expect(waits).toHaveBeenCalledTimes(3);
    waits.mockRestore();
  });

  it('follows the cursor and asks details in groups of 50', async () => {
    orders.orders = Array.from({ length: 120 }, (_, index) => ({
      ...sale,
      sn: `SN${index}`,
    }));
    const { bearer } = await client.connected();

    const log = await client.body<SyncLogDto>(client.sync(bearer, { days: 7 }));

    expect(log).toMatchObject({ ordersFound: 120, ordersSaved: 120 });
    expect(
      shopee.calls
        .filter((call) => call.path.endsWith('get_order_detail'))
        .map((call) => call.query.order_sn_list.split(',').length),
    ).toEqual([50, 50, 20]);
  });

  it('succeeds without asking details when there is no order', async () => {
    orders.orders = [];
    const { bearer } = await client.connected();

    expect(
      (await client.sync(bearer, { days: 7 }).expect(200)).body,
    ).toMatchObject({ status: 'success', ordersFound: 0, ordersSaved: 0 });
    expect(shopee.calls).toHaveLength(1);
  });

  it.each([0, 91, 1.5, 'abc', null])('rejects days = %p', async (days) => {
    const { bearer } = await client.connected();

    await client.sync(bearer, { days }).expect(400);

    expect(shopee.calls).toEqual([]);
  });

  it('records an incomplete order as a failure and saves nothing of it', async () => {
    orders.orders = [
      sale,
      { ...sale, sn: 'BAD', items: [{ itemId: 1, modelId: 2, quantity: 1 }] },
    ];
    const { bearer } = await client.connected();

    const log = await client.body<SyncLogDto>(client.sync(bearer));

    expect(log).toMatchObject({
      status: 'partial',
      ordersFound: 2,
      ordersSaved: 1,
      errors: [{ orderSn: 'BAD', from: null, to: null, code: 'invalid_order' }],
    });
    await client.get(bearer, '/orders/BAD').expect(404);
  });

  it('answers 404 and 400 for orders it cannot show', async () => {
    const { bearer } = await client.connected();

    const missing = await client.get(bearer, '/orders/NOPE').expect(404);

    expect((missing.body as { code: string }).code).toBe('order_not_found');
    await client.get(bearer, '/orders/no-pe!').expect(400);
  });

  it('refuses to sync without a connected shop', async () => {
    const { bearer } = await signUp(app, 'sem@loja.com');

    const refused = await client.sync(bearer).expect(403);

    expect((refused.body as { code: string }).code).toBe(
      'shopee_not_connected',
    );
    expect(shopee.calls).toEqual([]);
    expect(await app.get(PrismaService).orderSyncLog.count()).toBe(0);
  });
});
