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
import { connectedCatalog } from './support/catalog-app';
import { FakeCatalog } from './support/fake-catalog';
import { FakeListings } from './support/fake-listings';
import { adDay } from './support/fake-ads';
import { FakeShopee } from './support/fake-shopee';
import { ProfitabilityShop } from './support/profitability-app';

interface Diagnosis {
  signals: Record<string, unknown>[];
  keywords: Record<string, unknown>[];
  reviews: Record<string, unknown>[];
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

    expect(body).toMatchObject({
      itemId: '100',
      name: 'Saboneteira',
      checkedAt: expect.any(String) as string,
    });
    expect(
      body.signals.filter(
        (signal) => signal.pillar === 'block' || signal.pillar === 'shop',
      ),
    ).toEqual([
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
    ]);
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

    expect(
      body.signals.filter(
        (signal) => signal.pillar === 'block' || signal.pillar === 'shop',
      ),
    ).toEqual([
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
  const saboneteira = {
    item_id: 100,
    item_name: 'Saboneteira Porta Sabonete em Barra para Banheiro Lavabo',
    item_status: 'NORMAL',
    deboost: false,
  };
  const listingSignal = (body: Diagnosis, code: string) =>
    body.signals.find((signal) => signal.code === code);

  it('compares the listing with the rule or the reference', async () => {
    fake.items = [saboneteira];
    fake.images = ['1.jpg', '2.jpg'];
    fake.videos = [];
    fake.extra = { rating_star: 4.49, comment_count: 12 };
    fake.tree = [
      {
        attribute_id: 1,
        mandatory: true,
        name: 'Bluetooth',
        multi_lang: [{ language: 'pt-BR', value: 'Contém Bluetooth?' }],
      },
      { attribute_id: 2, mandatory: false, name: 'Material' },
      { attribute_id: 3, mandatory: false, name: 'Cor' },
    ];
    fake.attributes = [
      {
        attribute_id: 2,
        attribute_value_list: [{ value_id: 5, original_value_name: 'Inox' }],
        is_mandatory: false,
      },
    ];
    fake.keywords = [
      { keyword: 'lavabo', quality_score: 10, search_volume: 900 },
      { keyword: 'saboneteira banheiro', quality_score: 9, search_volume: 500 },
      { keyword: 'saboneteira inox', quality_score: 10, search_volume: 400 },
      { keyword: 'porta sabão', quality_score: 7, search_volume: 99999 },
    ];
    const { bearer } = await connected();

    const body = (await diagnose(bearer, '100').expect(200)).body as Diagnosis;

    expect(body.keywords).toEqual([
      { keyword: 'lavabo', searchVolume: 900, inTitle: true, inFirst45: false },
      {
        keyword: 'saboneteira banheiro',
        searchVolume: 500,
        inTitle: true,
        inFirst45: true,
      },
      {
        keyword: 'saboneteira inox',
        searchVolume: 400,
        inTitle: false,
        inFirst45: false,
      },
    ]);
    expect(listingSignal(body, 'title_keywords')).toMatchObject({
      status: 'ok',
      source: 'reference',
      value: ['saboneteira banheiro'],
    });
    expect(listingSignal(body, 'mandatory_attributes')).toEqual({
      pillar: 'listing',
      code: 'mandatory_attributes',
      status: 'problem',
      source: 'shopee',
      value: ['Contém Bluetooth?'],
      reference: null,
    });
    expect(listingSignal(body, 'optional_attributes')).toMatchObject({
      status: 'ok',
      source: 'reference',
      value: { filled: 1, total: 2 },
    });
    expect(listingSignal(body, 'rating')).toMatchObject({
      status: 'attention',
      value: 4.49,
      reference: 4.5,
    });
    expect(listingSignal(body, 'photos')).toMatchObject({
      status: 'attention',
      value: 2,
    });
    expect(listingSignal(body, 'video')?.status).toBe('attention');
    expect(listingSignal(body, 'stock')?.status).toBe('not_enough_data');
    expect(body.signals[0].status).toBe('problem');
  });

  it('returns reviews with only rating, text and date', async () => {
    fake.items = [saboneteira];
    fake.comments = [
      {
        comment_id: 1,
        comment: 'Chegou certinho',
        rating_star: 5,
        create_time: 1_765_000_000,
        buyer_username: 'maria.compradora',
        media: { image_url_list: [] },
      },
    ];
    const { bearer } = await connected();

    const response = await diagnose(bearer, '100').expect(200);

    expect((response.body as Diagnosis).reviews).toEqual([
      {
        rating: 5,
        text: 'Chegou certinho',
        date: '2025-12-06T05:46:40.000Z',
      },
    ]);
    expect(response.text).not.toContain('maria.compradora');
  });

  it('marks only what depends on a failed read as not enough data', async () => {
    fake.items = [saboneteira];
    fake.keywords = [
      { keyword: 'saboneteira', quality_score: 10, search_volume: 10 },
    ];
    fake.failing = 'get_recommended_keyword_list';
    const { bearer } = await connected();

    const body = (await diagnose(bearer, '100').expect(200)).body as Diagnosis;

    expect(listingSignal(body, 'title_keywords')?.status).toBe(
      'not_enough_data',
    );
    expect(body.keywords).toEqual([]);
    expect(listingSignal(body, 'photos')?.status).toBe('ok');
    expect(
      shopee.calls.filter((call) =>
        call.path.endsWith('get_recommended_keyword_list'),
      ),
    ).toHaveLength(1);
  });

  it('names the active variants of the synced product with no stock', async () => {
    const catalog = new FakeCatalog();
    catalog.products = [
      {
        id: 100,
        name: saboneteira.item_name,
        models: [
          { id: 1, name: 'Branca', price: 20, stock: 0 },
          { id: 2, name: 'Preta', price: 20, stock: 4 },
        ],
      },
    ];
    const user = await connectedCatalog(app, shopee, catalog);
    await user.sync();
    fake.items = [saboneteira];
    shopee.answer = (call) => fake.answer(call);

    const body = (await diagnose(user.bearer, '100').expect(200))
      .body as Diagnosis;

    expect(listingSignal(body, 'stock')).toMatchObject({
      status: 'attention',
      source: 'reference',
      value: ['Branca'],
    });
  });
  describe('market', () => {
    const world = new ProfitabilityShop(shopee);
    const vaso = {
      item_id: 100,
      item_name: 'Vaso',
      item_status: 'NORMAL',
      deboost: false,
    };

    beforeEach(() => {
      world.attach(app);
      world.reset();
    });

    async function synced() {
      const user = await world.synced();
      fake.items = [vaso];
      fake.extra = { rating_star: 4.8, comment_count: 2, views: 7 };
      shopee.answer = (call) => fake.answer(call);
      return user;
    }

    it('compares sales, ads CTR and ROAS with the reference', async () => {
      world.ads.reset([
        {
          id: 1,
          itemId: 100,
          days: {
            [adDay(2)]: {
              expense: 80,
              direct_gmv: 80,
              direct_order: 1,
              impression: 300,
              clicks: 4,
            },
          },
        },
      ]);
      const { bearer } = await synced();

      const body = (await diagnose(bearer, '100').expect(200))
        .body as Diagnosis;

      expect(listingSignal(body, 'sales_30d')).toEqual({
        pillar: 'market',
        code: 'sales_30d',
        status: 'ok',
        source: 'reference',
        value: { units7d: 10, units30d: 10, views: 7 },
        reference: { days: 30, minUnits: 1 },
      });
      expect(listingSignal(body, 'ads_ctr')).toMatchObject({
        status: 'attention',
        value: { impressions: 300, clicks: 4 },
      });
      expect(listingSignal(body, 'ads_roas')).toMatchObject({
        status: 'problem',
        value: 1,
      });
    });

    it('is a problem when nothing sold in 30 days', async () => {
      world.orders.orders = [];
      const { bearer } = await synced();

      const body = (await diagnose(bearer, '100').expect(200))
        .body as Diagnosis;

      expect(listingSignal(body, 'sales_30d')).toMatchObject({
        status: 'problem',
        value: { units7d: 0, units30d: 0 },
      });
    });
  });

  it('has no market figures for a product outside the catalog', async () => {
    fake.items = [saboneteira];
    const { bearer } = await connected();

    const body = (await diagnose(bearer, '100').expect(200)).body as Diagnosis;

    expect(
      body.signals
        .filter((signal) => signal.pillar === 'market')
        .map((signal) => signal.status),
    ).toEqual(['not_enough_data', 'not_enough_data', 'not_enough_data']);
  });
});
