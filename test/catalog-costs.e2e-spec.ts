import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { createApp, resetDatabase, signUp } from './support/app';
import { connectedCatalog } from './support/catalog-app';
import { FakeCatalog } from './support/fake-catalog';
import { FakeShopee } from './support/fake-shopee';

const vase = {
  id: 100,
  name: 'Vaso',
  models: [{ id: 11, name: 'Preto', price: 29.9, stock: 4 }],
};
const COST = '/catalog/products/100/variants/11/cost';

describe('Catalog costs (e2e)', () => {
  let app: INestApplication<App>;
  const shopee = new FakeShopee();
  const catalog = new FakeCatalog();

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
    catalog.products = [vase];
  });

  const get = (bearer: string, path: string) =>
    request(app.getHttpServer()).get(path).set('Authorization', bearer);
  const put = (bearer: string, body: object, path = COST) =>
    request(app.getHttpServer())
      .put(path)
      .set('Authorization', bearer)
      .send(body);
  async function synced() {
    const shop = await connectedCatalog(app, shopee, catalog);
    await shop.sync();
    return shop;
  }
  const cost = { unitCost: 89.9, packagingCost: 2, notes: 'PLA' };

  it('saves and reads the cost of a variation', async () => {
    const { bearer } = await synced();
    expect((await get(bearer, COST).expect(404)).body).toMatchObject({
      code: 'product_cost_not_found',
    });
    const saved = {
      modelId: '11',
      ...cost,
      isComplete: true,
    };
    expect((await put(bearer, cost).expect(200)).body).toEqual(saved);
    expect((await get(bearer, COST).expect(200)).body).toEqual(saved);
    expect(
      (await get(bearer, '/catalog/products/100/costs').expect(200)).body,
    ).toMatchObject({ variants: [{ modelId: '11', isComplete: true }] });
    expect(
      (await get(bearer, '/catalog/products/missing-costs').expect(200)).body,
    ).toMatchObject({ total: 0 });
  });

  it('takes the largest amount and lists an incomplete cost as missing', async () => {
    const { bearer } = await synced();
    const largest = { unitCost: 99_999_999.99, packagingCost: 0 };
    expect((await put(bearer, largest).expect(200)).body).toMatchObject({
      ...largest,
      isComplete: true,
    });
    expect(
      (await put(bearer, { unitCost: null, notes: 'x' }).expect(200)).body,
    ).toMatchObject({ unitCost: null, isComplete: false });
    expect(
      (await get(bearer, '/catalog/products/missing-costs').expect(200)).body,
    ).toMatchObject({ total: 1 });
  });

  it('refuses a bad body and leaves the stored cost alone', async () => {
    const { bearer } = await synced();
    await put(bearer, cost).expect(200);
    for (const body of [
      {},
      { notes: 'x' },
      { filament_cost: 1 },
      { ...cost, extra: 1 },
      ...[
        'filamentGrams',
        'filamentPricePerKg',
        'energyCost',
        'failureReserve',
        'filamentCost',
        'shopeeFeePct',
      ].flatMap((old) => [
        { ...cost, [old]: 1 },
        { ...cost, [old]: null },
      ]),
      ...['unitCost', 'packagingCost'].flatMap((field) => [
        { ...cost, [field]: -0.01 },
        { ...cost, [field]: 1.234 },
        { ...cost, [field]: 100_000_000 },
        { ...cost, [field]: '5' },
        { ...cost, [field]: 1e-7 },
      ]),
      { ...cost, notes: 'a'.repeat(2001) },
      [cost],
    ]) {
      await put(bearer, body).expect(400);
    }
    expect((await get(bearer, COST)).body).toMatchObject(cost);
    expect(
      (
        await put(
          bearer,
          cost,
          '/catalog/products/100/variants/99/cost',
        ).expect(404)
      ).body,
    ).toMatchObject({ code: 'variant_not_found' });
    await put(bearer, cost, '/catalog/products/100/variants/x/cost').expect(
      400,
    );
  });

  it('keeps each account and each shop apart', async () => {
    const ana = await synced();
    await put(ana.bearer, cost).expect(200);
    const bia = await signUp(app, 'bia@loja.com');
    const paths = [
      '/catalog/products/100',
      '/catalog/products/100/costs',
      COST,
    ];
    for (const path of paths) await get(bia.bearer, path).expect(404);
    await put(bia.bearer, { ...cost, unitCost: 1 }).expect(404);
    expect((await get(ana.bearer, COST)).body).toMatchObject(cost);
    expect((await get(bia.bearer, '/catalog/products')).body).toMatchObject({
      total: 0,
    });
    expect((await get(bia.bearer, '/catalog/sync/status')).body).toMatchObject({
      totalProducts: 0,
      lastSyncedAt: null,
    });

    await app.get(PrismaService).shopeeCredential.update({
      where: { userId: ana.userId },
      data: { shopId: 77n },
    });
    await get(ana.bearer, COST).expect(404);
    for (const path of [
      '/catalog/products',
      '/catalog/products/missing-costs',
    ]) {
      expect((await get(ana.bearer, path)).body).toMatchObject({ total: 0 });
    }

    const carla = await connectedCatalog(
      app,
      shopee,
      catalog,
      'carla@loja.com',
      55,
    );
    await carla.sync();
    expect((await get(carla.bearer, COST).expect(404)).body).toMatchObject({
      code: 'product_cost_not_found',
    });
  });
});
