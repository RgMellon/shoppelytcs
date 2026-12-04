import { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { createApp, resetDatabase, resetThrottle, signUp } from './support/app';
import { daysAgo, FakeOrders, type FakeOrder } from './support/fake-orders';
import { FakeShopee } from './support/fake-shopee';
import { ordersClient } from './support/orders-app';

const order = (
  sn: string,
  status: string,
  createdAt: Date,
  price = 10,
): FakeOrder => ({
  sn,
  status,
  createdAt,
  items: [{ itemId: 100, modelId: 11, quantity: 2, price }],
});

interface Orders {
  items: { orderSn: string; units: number }[];
  total: number;
}

describe('Orders queries (e2e)', () => {
  let app: INestApplication<App>;
  const shopee = new FakeShopee();
  const orders = new FakeOrders();
  let client: ReturnType<typeof ordersClient>;
  const lateAtNight = new Date(
    `${daysAgo(10).toISOString().slice(0, 10)}T02:30:00Z`,
  );
  const thatDayInSaoPaulo = new Date(lateAtNight.getTime() - 3 * 3_600_000)
    .toISOString()
    .slice(0, 10);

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
    orders.failing = () => false;
    orders.delayMs = 0;
    orders.orders = [
      order('B', 'COMPLETED', daysAgo(1)),
      order('A', 'CANCELLED', daysAgo(1)),
      order('LATE', 'SHIPPED', lateAtNight, 5),
      order('OLD', 'TO_CONFIRM_RECEIVE', daysAgo(60), 7),
    ];
  });

  async function synced(days = 90) {
    const user = await client.connected();
    await client.sync(user.bearer, { days }).expect(200);
    return user;
  }
  const list = (bearer: string, query = '') =>
    client.body<Orders>(client.get(bearer, `/orders${query}`));
  const sns = (page: Orders) => page.items.map((item) => item.orderSn);

  it('lists the newest orders first, ties by order number', async () => {
    const { bearer } = await synced();

    const page = await list(bearer, '?pageSize=3');

    expect(sns(page)).toEqual(['A', 'B', 'LATE']);
    expect(page).toMatchObject({ total: 4, page: 1, pageSize: 3 });
    expect(page.items[0].units).toBe(2);
  });

  it('filters by status', async () => {
    const { bearer } = await synced();

    expect(sns(await list(bearer, '?status=CANCELLED'))).toEqual(['A']);
    expect(sns(await list(bearer, '?status=NOBODY'))).toEqual([]);
    await client.get(bearer, '/orders?status=banana').expect(400);
  });

  it('filters by days of Sao Paulo, both ends included', async () => {
    const { bearer } = await synced();

    const page = await list(
      bearer,
      `?from=${thatDayInSaoPaulo}&to=${thatDayInSaoPaulo}`,
    );

    expect(sns(page)).toEqual(['LATE']);
  });

  it.each(['to=9999-12-31', 'from=0999-01-01'])(
    'answers the far away but valid %s',
    async (query) => {
      const { bearer } = await synced();

      expect(await list(bearer, `?${query}`)).toMatchObject({ total: 4 });
    },
  );

  it.each(['from=2026-02-30', 'to=yesterday', 'from=2026-11-02&to=2026-11-01'])(
    'rejects %s',
    async (query) => {
      const { bearer } = await client.connected();

      await client.get(bearer, `/orders?${query}`).expect(400);
    },
  );

  it('summarizes the sales of a period and says what it covers', async () => {
    const { bearer } = await synced(90);

    const month = await client.body<object>(
      client.get(bearer, '/orders/summary'),
    );

    expect(month).toMatchObject({
      period: '30d',
      complete: true,
      failedOrders: 0,
      totalOrders: 2,
      unitsSold: 4,
      unpricedUnits: 0,
      grossRevenue: 30,
      items: [
        { itemId: '100', modelId: '11', units: 4, revenue: 30, orders: 2 },
      ],
    });
    expect(
      await client.body<object>(
        client.get(bearer, '/orders/summary?period=90d'),
      ),
    ).toMatchObject({ totalOrders: 3, grossRevenue: 44 });
    await client.get(bearer, '/orders/summary?period=1y').expect(400);
  });

  it('says the summary is incomplete after a short sync', async () => {
    const { bearer } = await synced(1);

    expect(
      await client.body<object>(
        client.get(bearer, '/orders/summary?period=7d'),
      ),
    ).toMatchObject({ complete: false });
  });

  it('is empty for an account without a shop', async () => {
    await synced();
    const other = await signUp(app, 'sem@loja.com');

    expect(await list(other.bearer)).toMatchObject({ items: [], total: 0 });
    expect(
      await client.body<object>(client.get(other.bearer, '/orders/summary')),
    ).toMatchObject({
      totalOrders: 0,
      grossRevenue: 0,
      coveredFrom: null,
      complete: false,
    });
    await client.get(other.bearer, '/orders/B').expect(404);
  });

  it('shows nothing of another account with a shop', async () => {
    await synced();
    const bia = await client.connected('bia@loja.com', 77);

    expect(await list(bia.bearer)).toMatchObject({ total: 0 });
    expect(
      await client.body<object>(client.get(bia.bearer, '/orders/summary')),
    ).toMatchObject({ totalOrders: 0 });
  });
});
