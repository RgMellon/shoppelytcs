import { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { addDays, dayOf } from '../src/common/calendar/sao-paulo-calendar';
import { createApp, resetDatabase, resetThrottle, signUp } from './support/app';
import { FakeFlashSales } from './support/fake-flash-sales';
import { FakeShopee } from './support/fake-shopee';
import { flashSalesClient } from './support/flash-sales-app';

describe('Flash sales (e2e)', () => {
  let app: INestApplication<App>;
  const shopee = new FakeShopee();
  let fake: FakeFlashSales;
  let client: ReturnType<typeof flashSalesClient>;

  beforeAll(async () => {
    await shopee.start();
    app = await createApp();
  });
  afterAll(async () => {
    await app.close();
    await shopee.stop();
  });
  beforeEach(async () => {
    await resetDatabase(app);
    resetThrottle(app);
    shopee.calls = [];
    fake = new FakeFlashSales();
    client = flashSalesClient(app, shopee, fake);
  });

  const models = [
    { itemId: 100, modelId: 11, price: 19.9, stock: 3 },
    { itemId: 100, modelId: 12, price: 35.9, stock: 3, status: 0 },
  ];

  it('shows the ongoing sale with its enabled offers', async () => {
    fake.sales = [{ id: 1, day: '2026-12-11', type: 2, models }];
    const { bearer } = await client.connected();

    const { body } = await client
      .call('get', bearer, '/flash-sales/current')
      .expect(200);

    expect(body.current).toMatchObject({
      id: '1',
      startsAt: '2026-12-11T03:00:00.000Z',
      offers: [{ modelId: '11', price: 19.9, stock: 3, purchaseLimit: 0 }],
    });
    expect(body.current.offers).toHaveLength(1);
    expect(client.writes()).toEqual([]);
  });

  it('answers null when nothing is on', async () => {
    const { bearer } = await client.connected();

    const { body } = await client
      .call('get', bearer, '/flash-sales/current')
      .expect(200);

    expect(body.current).toBeNull();
  });

  it('refuses an account with no shop', async () => {
    const { bearer } = await signUp(app, 'sem@loja.com');

    const { body } = await client
      .call('get', bearer, '/flash-sales/current')
      .expect(403);

    expect(body.code).toBe('shopee_not_connected');
  });

  const today = dayOf(new Date());
  const tomorrow = addDays(today, 1);

  it('repeats the ongoing sale tomorrow and remembers the run', async () => {
    fake.sales = [{ id: 1, day: today, type: 2, models }];
    fake.slots = [{ id: 70, day: tomorrow }];
    const { bearer } = await client.connected();

    const { body } = await client
      .call('post', bearer, '/flash-sales/repeat')
      .expect(200);

    expect(body).toMatchObject({
      targetDay: tomorrow,
      status: 'created',
      sentCount: 1,
    });
    expect(client.writes().map((call) => call.body)).toEqual([
      { timeslot_id: 70 },
      {
        flash_sale_id: 900,
        items: [
          {
            item_id: 100,
            purchase_limit: 0,
            models: [{ model_id: 11, input_promo_price: 19.9, stock: 3 }],
          },
        ],
      },
    ]);
    const view = await client
      .call('get', bearer, '/flash-sales/current')
      .expect(200);
    expect(view.body.lastRun).toMatchObject({ status: 'created' });
  });

  it('answers 502 when Shopee fails', async () => {
    fake.sales = [{ id: 1, day: today, type: 2, models }];
    fake.slots = [{ id: 70, day: tomorrow }];
    const { bearer } = await client.connected();
    fake.failing = 'create_shop_flash_sale';

    await client.call('post', bearer, '/flash-sales/repeat').expect(502);
  });
});
