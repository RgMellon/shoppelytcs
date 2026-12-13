import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import {
  connectShop,
  createApp,
  resetDatabase,
  resetThrottle,
  signUp,
} from './support/app';
import { FakeListings } from './support/fake-listings';
import { FakeShopee } from './support/fake-shopee';

interface Diagnosis {
  signals: Record<string, unknown>[];
}

describe('Listing diagnosis (e2e)', () => {
  let app: INestApplication<App>;
  const shopee = new FakeShopee();
  let fake: FakeListings;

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
    fake = new FakeListings();
    shopee.answer = (call) => fake.answer(call);
  });

  async function connected() {
    const user = await signUp(app, 'ana@loja.com');
    expect((await connectShop(app, user.bearer, 55)).status).toBe(200);
    shopee.calls = [];
    return user;
  }

  const diagnose = (bearer: string, itemId: string) =>
    request(app.getHttpServer())
      .get(`/insights/products/${itemId}/diagnosis`)
      .set('Authorization', bearer);

  const metric = (
    name: string,
    current: number | null,
    value: number,
    comparator: string,
  ) => ({
    metric_name: name,
    current_period: current,
    target: { value, comparator },
  });

  it('shows the block and the shop health, problems first', async () => {
    fake.items = [
      {
        item_id: 100,
        item_name: 'Saboneteira',
        item_status: 'NORMAL',
        deboost: true,
      },
    ];
    fake.metrics = [
      metric('response_rate', 60, 60, '>='),
      metric('shop_rating', null, 4.5, '>='),
      metric('late_shipment_rate', 6, 5, '<'),
    ];
    const { bearer } = await connected();

    const body = (await diagnose(bearer, '100').expect(200)).body as Diagnosis;

    expect(body).toEqual({
      itemId: '100',
      name: 'Saboneteira',
      checkedAt: expect.any(String) as string,
      signals: [
        {
          pillar: 'block',
          code: 'deboost',
          status: 'problem',
          source: 'shopee',
          value: { item_status: 'NORMAL', deboost: true },
          reference: null,
        },
        {
          pillar: 'shop',
          code: 'late_shipment_rate',
          status: 'problem',
          source: 'shopee',
          value: 6,
          reference: { value: 5, comparator: '<' },
        },
        expect.objectContaining({
          code: 'item_status',
          status: 'ok',
        }) as object,
        expect.objectContaining({
          code: 'response_rate',
          status: 'ok',
        }) as object,
      ],
    });
    expect(shopee.calls.every((call) => call.method === 'GET')).toBe(true);
  });

  it('diagnoses a banned item the catalog never synced', async () => {
    fake.items = [
      {
        item_id: 200,
        item_name: 'Banido',
        item_status: 'BANNED',
        deboost: false,
      },
    ];
    const { bearer } = await connected();

    const body = (await diagnose(bearer, '200').expect(200)).body as Diagnosis;

    expect(body.signals[0]).toMatchObject({
      code: 'item_status',
      status: 'problem',
      value: { item_status: 'BANNED' },
    });
  });

  it('answers 404 for an item of another shop', async () => {
    const { bearer } = await connected();

    const body = (await diagnose(bearer, '22912345678').expect(404))
      .body as Diagnosis;

    expect(body).toMatchObject({ code: 'product_not_found' });
  });

  it('answers 400 for an id with letters', async () => {
    const { bearer } = await connected();

    await diagnose(bearer, '12abc').expect(400);
  });

  it('answers 401 without a token', async () => {
    await request(app.getHttpServer())
      .get('/insights/products/100/diagnosis')
      .expect(401);
  });

  it('answers 502 when the item status cannot be read', async () => {
    fake.failing = 'get_item_violation_info';
    const { bearer } = await connected();

    const body = (await diagnose(bearer, '100').expect(502)).body as Diagnosis;

    expect(body).toMatchObject({ code: 'shopee_request_failed' });
  });

  it('keeps the block when the shop health fails, trying it once', async () => {
    fake.items = [
      {
        item_id: 100,
        item_name: 'Saboneteira',
        item_status: 'UNLIST',
        deboost: false,
      },
    ];
    fake.failing = 'get_shop_performance';
    const { bearer } = await connected();

    const body = (await diagnose(bearer, '100').expect(200)).body as Diagnosis;

    expect(body.signals).toEqual([
      expect.objectContaining({ code: 'item_status', status: 'attention' }),
      expect.objectContaining({
        code: 'shop_performance',
        status: 'not_enough_data',
      }),
      expect.objectContaining({ code: 'deboost', status: 'ok' }),
    ]);
    expect(
      shopee.calls.filter((call) => call.path.endsWith('get_shop_performance')),
    ).toHaveLength(1);
  });
});
