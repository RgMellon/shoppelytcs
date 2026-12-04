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
  models: [
    { id: 11, name: 'Preto', price: 29.9, stock: 4 },
    { id: 12, name: 'Branco', price: 31.5, stock: 0 },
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
      variants: [
        {
          modelId: '11',
          name: 'Preto',
          price: 29.9,
          originalPrice: 39.9,
          stockAvailable: 4,
          stockReserved: 1,
        },
        {
          modelId: '12',
          name: 'Branco',
          price: 31.5,
          originalPrice: 41.5,
          stockAvailable: 0,
          stockReserved: 1,
        },
      ],
    });
    const single = (await get(bearer, '/catalog/products/200').expect(200))
      .body as { variants: object[] };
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
});
