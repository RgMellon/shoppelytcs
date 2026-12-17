import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { connectShop, createApp, resetDatabase, signUp } from './support/app';
import { FakeCatalog } from './support/fake-catalog';
import { FakeShopee } from './support/fake-shopee';

const vase = {
  id: 100,
  name: 'Vaso',
  images: ['https://img/vaso-1', 'https://img/vaso-2'],
  colors: [{ name: 'Preto', image: 'https://img/preto' }, { name: 'Branco' }],
  models: [
    { id: 11, name: 'Preto', price: 29.9, stock: 4, tierIndex: [0] },
    { id: 12, name: 'Branco', price: 31.5, stock: 0, tierIndex: [1] },
  ],
};
const hook = {
  id: 200,
  name: 'Gancho',
  hasModel: false,
  models: [{ id: 0, price: 9.9, stock: 7 }],
};

describe('Catalog sync (e2e)', () => {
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
    shopee.calls = [];
    shopee.answer = catalog.answer;
    catalog.products = [vase, hook];
    catalog.failing = () => false;
  });

  const get = (bearer: string, path: string) =>
    request(app.getHttpServer()).get(path).set('Authorization', bearer);
  const sync = (bearer: string) =>
    request(app.getHttpServer())
      .post('/catalog/sync')
      .set('Authorization', bearer);
  async function connected(email = 'ana@loja.com', shopId = 55) {
    const user = await signUp(app, email);
    shopee.answer = (call) =>
      call.path === '/api/v2/auth/token/get'
        ? {
            body: {
              access_token: 'a',
              refresh_token: 'r',
              expire_in: 14400,
              shop_id_list: [shopId],
              error: '',
            },
          }
        : catalog.answer(call);
    await connectShop(app, user.bearer, shopId).then((r) =>
      expect(r.status).toBe(200),
    );
    shopee.calls = [];
    return user;
  }

  it('imports products with variants, prices and stock', async () => {
    const { bearer } = await connected();

    expect((await sync(bearer).expect(200)).body).toEqual({
      status: 'success',
      productsFound: 2,
      productsSaved: 2,
      variantsSaved: 3,
      productsFailed: 0,
      productsDeactivated: 0,
      errors: [],
    });

    expect(
      (await get(bearer, '/catalog/products/100').expect(200)).body,
    ).toEqual({
      itemId: '100',
      name: 'Vaso',
      status: 'NORMAL',
      hasModel: true,
      syncedAt: expect.any(String) as string,
      images: ['https://img/vaso-1', 'https://img/vaso-2'],
      variants: [
        {
          modelId: '11',
          name: 'Preto',
          imageUrl: 'https://img/preto',
          price: 29.9,
          originalPrice: 39.9,
          stockAvailable: 4,
          stockReserved: 1,
        },
        {
          modelId: '12',
          name: 'Branco',
          imageUrl: null,
          price: 31.5,
          originalPrice: 41.5,
          stockAvailable: 0,
          stockReserved: 1,
        },
      ],
    });
    const single = (await get(bearer, '/catalog/products/200').expect(200))
      .body as { images: string[]; variants: object[] };
    expect(single).toMatchObject({ images: [] });
    expect(single.variants).toMatchObject([
      { modelId: '0', name: null, price: 9.9, stockAvailable: 7 },
    ]);
    expect(new Set(shopee.calls.map((call) => call.method))).toEqual(
      new Set(['GET']),
    );
    expect(new Set(shopee.calls.map((call) => call.path))).toEqual(
      new Set([
        '/api/v2/product/get_item_list',
        '/api/v2/product/get_item_base_info',
        '/api/v2/product/get_model_list',
      ]),
    );
  });

  it('lists only the cover of each product', async () => {
    const { bearer } = await connected();
    await sync(bearer).expect(200);
    const { items } = (await get(bearer, '/catalog/products').expect(200))
      .body as { items: { itemId: string; coverUrl: string | null }[] };
    expect(items.map(({ itemId, coverUrl }) => ({ itemId, coverUrl }))).toEqual(
      [
        { itemId: '200', coverUrl: null },
        { itemId: '100', coverUrl: 'https://img/vaso-1' },
      ],
    );
  });

  it('answers 400 for a bad id and 404 for an unknown product', async () => {
    const { bearer } = await connected();
    await get(bearer, '/catalog/products/abc').expect(400);
    await get(bearer, '/catalog/products/0').expect(400);
    expect(
      (await get(bearer, '/catalog/products/999').expect(404)).body,
    ).toMatchObject({ code: 'product_not_found' });
  });

  it('does not call Shopee without a usable shop', async () => {
    const { bearer } = await signUp(app, 'sem@loja.com');
    expect((await sync(bearer).expect(403)).body).toMatchObject({
      code: 'shopee_not_connected',
    });
    const other = await connected();
    await app.get(PrismaService).shopeeCredential.updateMany({
      data: { refreshFailedAt: new Date(), expiresAt: new Date(0) },
    });
    expect((await sync(other.bearer).expect(403)).body).toMatchObject({
      code: 'shopee_reconnect_required',
    });
    expect(shopee.calls).toEqual([]);
  });

  it('updates rows in place and keeps what left the shop', async () => {
    const { bearer } = await connected();
    await sync(bearer).expect(200);
    const prisma = app.get(PrismaService);
    const black = await prisma.productVariant.findFirstOrThrow({
      where: { modelId: 11n },
    });
    await prisma.productCost.create({
      data: { variantId: black.id, unitCost: 5 },
    });

    catalog.products = [
      { ...vase, name: 'Vaso novo', models: [vase.models[1]] },
    ];
    expect((await sync(bearer).expect(200)).body).toMatchObject({
      status: 'success',
      productsDeactivated: 1,
    });
    expect((await get(bearer, '/catalog/products/100')).body).toMatchObject({
      name: 'Vaso novo',
      variants: [{ modelId: '12' }],
    });
    expect((await get(bearer, '/catalog/products/200')).body).toMatchObject({
      status: 'INACTIVE',
    });
    expect((await get(bearer, '/catalog/sync/status')).body).toMatchObject({
      totalProducts: 1,
      totalVariants: 1,
    });

    catalog.products = [vase, hook];
    await sync(bearer).expect(200);
    expect(await prisma.product.count()).toBe(2);
    expect(await prisma.productVariant.count()).toBe(3);
    expect(
      await prisma.productCost.findMany({ where: { variantId: black.id } }),
    ).toHaveLength(1);
    expect((await get(bearer, '/catalog/products/200')).body).toMatchObject({
      status: 'NORMAL',
    });
  });

  it('reports the last sync, also for a shop without products', async () => {
    const { bearer } = await connected();
    const status = async () =>
      (await get(bearer, '/catalog/sync/status').expect(200)).body as {
        lastSyncedAt: string | null;
      };
    expect(await status()).toEqual({
      lastSyncedAt: null,
      lastRun: null,
      totalProducts: 0,
      totalVariants: 0,
    });

    catalog.products = [];
    await sync(bearer).expect(200);
    const first = (await status()).lastSyncedAt;
    expect(first).not.toBeNull();

    catalog.failing = (call) => call.path.endsWith('/get_item_list');
    const failed = await sync(bearer).expect(502);
    expect(failed.body).toMatchObject({ code: 'shopee_request_failed' });
    expect(await status()).toMatchObject({
      lastSyncedAt: first,
      lastRun: {
        status: 'failed',
        errors: [{ itemId: null, code: 'error_server' }],
      },
    });
  });

  it('names the failed product without leaking the request', async () => {
    const { bearer } = await connected();
    catalog.failing = (call) => call.query.item_id === '200';
    const body = (await sync(bearer).expect(200)).body as object;
    expect(body).toMatchObject({
      status: 'partial',
      errors: [{ itemId: '200', code: 'error_server' }],
    });
    expect(JSON.stringify(body)).not.toMatch(/sign=|access_token|127\.0\.0\.1/);
  });

  it('stops without writing more when the shop changes mid-sync', async () => {
    const { bearer, userId } = await connected();
    const prisma = app.get(PrismaService);
    const answer = shopee.answer;
    let change: Promise<unknown> = Promise.resolve();
    shopee.answer = (call) => {
      if (call.path.endsWith('/get_item_list')) {
        change = prisma.shopeeCredential
          .update({ where: { userId }, data: { shopId: 77n } })
          .then(() => undefined);
        return { ...answer(call), delayMs: 300 };
      }
      return answer(call);
    };
    expect((await sync(bearer).expect(409)).body).toMatchObject({
      code: 'shopee_shop_changed',
    });
    await change;
    expect(await prisma.product.count()).toBe(0);
  });
});
