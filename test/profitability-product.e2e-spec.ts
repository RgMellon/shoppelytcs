import { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { createApp, resetDatabase, resetThrottle, signUp } from './support/app';
import { FakeShopee } from './support/fake-shopee';
import { ProfitabilityShop } from './support/profitability-app';
import { adDay } from './support/fake-ads';

describe('Profitability of a product (e2e)', () => {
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
  });

  it('shows the margin of a product from what was synced', async () => {
    const { bearer } = await world.synced();
    shopee.calls = [];

    const detail = await world.body<object>(
      bearer,
      '/profitability/products/100',
    );

    expect(detail).toMatchObject({
      period: '30d',
      from: adDay(30),
      to: adDay(1),
      periodEnd: 'yesterday',
      note: 'shopee_summary_includes_today',
      complete: true,
      product: {
        itemId: '100',
        status: 'healthy',
        units: 10,
        revenue: 500,
        productionCost: 120,
        shopeeFee: 100,
        adsExpense: 80,
        netProfit: 200,
        marginPct: 0.4,
      },
      variants: [{ modelId: '11', contributionProfit: 280 }],
    });
    expect(shopee.calls).toEqual([]);
  });

  it('rejects a bad period or item id and does not know other items', async () => {
    const { bearer } = await world.synced();

    await world
      .get(bearer, '/profitability/products/100?period=today')
      .expect(400);
    await world.get(bearer, '/profitability/products/abc').expect(400);
    const missing = await world
      .get(bearer, '/profitability/products/999')
      .expect(404);

    expect(missing.body).toMatchObject({ code: 'product_not_found' });
  });

  it('never shows the numbers of another account', async () => {
    await world.synced();
    const stranger = await signUp(app, 'bia@loja.com');

    await world.get(stranger.bearer, '/profitability/products/100').expect(404);
    await world.get('', '/profitability/products/100').expect(401);

    const other = await world.connected('carla@loja.com', 77);
    await world.get(other.bearer, '/profitability/products/100').expect(404);
  });

  it('writes nothing while reading', async () => {
    const { bearer } = await world.synced();
    const before = await world.rows();

    await world.body(bearer, '/profitability/products/100?period=90d');

    expect(await world.rows()).toEqual(before);
  });
});
