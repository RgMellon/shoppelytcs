import { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import type { App } from 'supertest/types';
import type {
  CurrentFlashSaleDto,
  FlashSaleRunDto,
} from '../src/modules/flash.sale/interface/dto/flash-sale.dto';
import { RunDueFlashSalesUseCase } from '../src/modules/flash.sale/application/use-cases/run-due-flash-sales.use-case';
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

  const view = async (bearer: string) =>
    (await client.call('get', bearer, '/flash-sales/current').expect(200))
      .body as CurrentFlashSaleDto;

  const models = [
    { itemId: 100, modelId: 11, price: 19.9, stock: 3 },
    { itemId: 100, modelId: 12, price: 35.9, stock: 3, status: 0 },
  ];

  it('shows the ongoing sale with its enabled offers', async () => {
    fake.sales = [{ id: 1, day: '2026-12-11', type: 2, models }];
    const { bearer } = await client.connected();

    const body = await view(bearer);

    expect(body.current).toMatchObject({
      id: '1',
      startsAt: '2026-12-11T03:00:00.000Z',
      offers: [
        {
          modelId: '11',
          itemName: 'Item 100',
          itemImage: expect.stringMatching(/img-100_tn$/) as string,
          price: 19.9,
          stock: 3,
          purchaseLimit: 0,
        },
      ],
    });
    expect(body.current!.offers).toHaveLength(1);
    expect(client.writes()).toEqual([]);
  });

  it('answers null when nothing is on', async () => {
    const { bearer } = await client.connected();

    const body = await view(bearer);

    expect(body.current).toBeNull();
  });

  it('refuses an account with no shop', async () => {
    const { bearer } = await signUp(app, 'sem@loja.com');

    const response = await client
      .call('get', bearer, '/flash-sales/current')
      .expect(403);

    expect(response.body).toMatchObject({ code: 'shopee_not_connected' });
  });

  const today = dayOf(new Date());
  const tomorrow = addDays(today, 1);

  it('repeats the ongoing sale tomorrow and remembers the run', async () => {
    fake.sales = [{ id: 1, day: today, type: 2, models }];
    fake.slots = [{ id: 70, day: tomorrow }];
    const { bearer } = await client.connected();

    const body = (
      await client.call('post', bearer, '/flash-sales/repeat').expect(200)
    ).body as FlashSaleRunDto;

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
    expect((await view(bearer)).lastRun).toMatchObject({ status: 'created' });
  });

  it('answers 502 when Shopee fails', async () => {
    fake.sales = [{ id: 1, day: today, type: 2, models }];
    fake.slots = [{ id: 70, day: tomorrow }];
    const { bearer } = await client.connected();
    fake.failing = 'create_shop_flash_sale';

    await client.call('post', bearer, '/flash-sales/repeat').expect(502);
  });

  const job = () =>
    app.get(RunDueFlashSalesUseCase, { strict: false }).execute();

  it('is scheduled for 10, 14 and 18 in Sao Paulo', () => {
    const cron = app
      .get(SchedulerRegistry, { strict: false })
      .getCronJob('flash-sale-repeat');

    expect(cron.cronTime.source).toBe('0 10,14,18 * * *');
    expect(cron.cronTime.timeZone).toBe('America/Sao_Paulo');
  });

  it('writes only for accounts that turned the automation on', async () => {
    fake.sales = [{ id: 1, day: today, type: 2, models }];
    fake.slots = [{ id: 70, day: tomorrow }];
    const { bearer } = await client.connected();

    await job();
    expect(client.writes()).toEqual([]);

    await client
      .call('put', bearer, '/flash-sales/automation')
      .send({ enabled: true })
      .expect(200, { enabled: true });
    await job();
    await job();

    expect(client.writes()).toHaveLength(2);
    expect((await view(bearer)).automation).toEqual({ enabled: true });
  });

  it('stops writing once turned off', async () => {
    fake.sales = [{ id: 1, day: today, type: 2, models }];
    fake.slots = [{ id: 70, day: tomorrow }];
    const { bearer } = await client.connected();
    const toggle = (enabled: unknown) =>
      client.call('put', bearer, '/flash-sales/automation').send({ enabled });
    await toggle(true).expect(200);
    await toggle(false).expect(200);
    await toggle('yes').expect(400);

    await job();

    expect(client.writes()).toEqual([]);
  });

  it('reads every page of sales and a product with no variation', async () => {
    const older = Array.from({ length: 100 }, (_, index) => ({
      id: index + 1,
      day: addDays(today, index - 200),
      type: 3,
      models,
    }));
    fake.sales = [...older, { id: 500, day: today, type: 2, models }];
    fake.plainItems = [
      {
        item_id: 200,
        item_name: 'Plain',
        status: 1,
        input_promotion_price: 9.9,
        campaign_stock: 2,
      },
    ];
    const { bearer } = await client.connected();

    const body = await view(bearer);

    expect(body.current!.id).toBe('500');
    expect(body.current!.offers).toMatchObject([
      { itemId: '100' },
      { itemId: '200', modelId: null, price: 9.9, stock: 2 },
    ]);
  });
});
