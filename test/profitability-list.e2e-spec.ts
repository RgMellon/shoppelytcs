import { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { createApp, resetDatabase, resetThrottle, signUp } from './support/app';
import { FakeShopee } from './support/fake-shopee';
import { ProfitabilityShop } from './support/profitability-app';

interface List {
  items: { itemId: string; status: string }[];
  total: number;
  complete: boolean;
}

describe('Profitability list (e2e)', () => {
  let app: INestApplication<App>;
  const shopee = new FakeShopee();
  const world = new ProfitabilityShop(shopee);

  beforeAll(async () => {
    await shopee.start();
    app = await createApp();
    world.attach(app);
  });
  afterAll(async () => {
    await app.close();
    await shopee.stop();
  });
  beforeEach(async () => {
    await resetDatabase(app);
    resetThrottle(app);
    world.reset();
    world.catalog.products.push({
      id: 200,
      name: 'Prato',
      models: [{ id: 21, name: 'Branco', price: 20, stock: 3 }],
    });
  });

  const list = (bearer: string, query = '') =>
    world.body<List>(bearer, `/profitability/products${query}`);
  const ids = (page: List) => page.items.map((item) => item.itemId);

  it('lists every product, the ones without profit last', async () => {
    const { bearer } = await world.synced();

    const page = await list(bearer);

    expect(page).toMatchObject({
      items: [
        { itemId: '100', status: 'healthy', netProfit: 200 },
        { itemId: '200', status: 'no_data', netProfit: null },
      ],
      page: 1,
      pageSize: 20,
      total: 2,
      complete: true,
    });
    expect(page.items[0]).not.toHaveProperty('variants');
  });

  it('filters by state before paging', async () => {
    const { bearer } = await world.synced();

    const page = await list(bearer, '?status=no_data&pageSize=1');

    expect(ids(page)).toEqual(['200']);
    expect(page.total).toBe(1);
    expect(ids(await list(bearer, '?status=loss'))).toEqual([]);
  });

  it('explains each product', async () => {
    const { bearer } = await world.synced();

    expect(await list(bearer)).toMatchObject({
      items: [
        { itemId: '100', diagnoses: [] },
        {
          itemId: '200',
          diagnoses: [{ code: 'stale_stock' }, { code: 'missing_cost' }],
        },
      ],
    });
  });

  it.each(['status=broken', 'status=', 'period=1d', 'pageSize=101'])(
    'rejects %s',
    async (query) => {
      const { bearer } = await world.connected();

      await world.get(bearer, `/profitability/products?${query}`).expect(400);
    },
  );

  it('is empty and incomplete without a connected shop', async () => {
    await world.synced();
    const stranger = await signUp(app, 'bia@loja.com');

    expect(await list(stranger.bearer)).toMatchObject({
      items: [],
      total: 0,
      complete: false,
    });
  });
});
