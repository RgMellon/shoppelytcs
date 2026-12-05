import { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { createApp, resetDatabase, resetThrottle, signUp } from './support/app';
import { adDay } from './support/fake-ads';
import { FakeShopee } from './support/fake-shopee';
import { ProfitabilityShop } from './support/profitability-app';

describe('Profitability of the shop (e2e)', () => {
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
    world.ads.campaigns.push({
      id: 2,
      itemId: 200,
      days: { [adDay(3)]: { expense: 15 } },
    });
  });

  it('summarizes the shop', async () => {
    const { bearer } = await world.synced();

    expect(await world.body(bearer, '/profitability/summary')).toMatchObject({
      complete: true,
      products: { total: 2, healthy: 1, no_data: 1 },
      totals: { revenue: 500, adsExpense: 95 },
      profitKnown: 200,
      unattributedAdsExpense: 0,
      productsWithoutCost: [{ itemId: '200', adsExpense: 15 }],
    });
  });

  it('lists what needs action', async () => {
    const { bearer } = await world.synced();

    expect(await world.body(bearer, '/profitability/alerts')).toMatchObject({
      complete: true,
      total: 1,
      items: [
        {
          itemId: '200',
          diagnoses: [
            { code: 'ads_not_converting' },
            { code: 'stale_stock' },
            { code: 'missing_cost' },
          ],
        },
      ],
    });
  });

  it('answers a zeroed shop without profit to a stranger', async () => {
    await world.synced();
    const stranger = await signUp(app, 'bia@loja.com');

    expect(
      await world.body(stranger.bearer, '/profitability/summary'),
    ).toMatchObject({
      complete: false,
      products: { total: 0 },
      totals: { revenue: 0, adsExpense: 0 },
      profitKnown: null,
      marginPct: null,
    });
    expect(
      await world.body(stranger.bearer, '/profitability/alerts'),
    ).toMatchObject({ complete: false, total: 0 });
    await world.get('', '/profitability/summary').expect(401);
    await world.get('', '/profitability/alerts').expect(401);
  });

  it('exports the whole report as JSON', async () => {
    const { bearer } = await world.synced();

    const report = await world.body<{ products: unknown[] }>(
      bearer,
      '/profitability/report?format=json',
    );

    expect(report).toMatchObject({
      period: '30d',
      complete: true,
      summary: { profitKnown: 200 },
      products: [
        { itemId: '100', variants: [{ modelId: '11' }], diagnoses: [] },
        { itemId: '200', missingCosts: [{ modelId: '21' }] },
      ],
    });
    expect(report).toHaveProperty('generatedAt');
    expect(report).toHaveProperty('legend.profitKnown');
    await world.get(bearer, '/profitability/report?format=csv').expect(400);
    await world.get('', '/profitability/report').expect(401);
  });

  it('rejects another period', async () => {
    const { bearer } = await world.connected();

    await world.get(bearer, '/profitability/summary?period=1d').expect(400);
    await world.get(bearer, '/profitability/alerts?page=0').expect(400);
  });
});
