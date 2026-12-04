import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createApp, resetDatabase } from './support/app';
import { FakeCatalog } from './support/fake-catalog';
import { connectedCatalog } from './support/catalog-app';
import { FakeShopee } from './support/fake-shopee';

const product = (id: number, name: string, price: number) => ({
  id,
  name,
  models: [{ id: id * 10, price, stock: id }],
});

describe('Catalog listing (e2e)', () => {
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
  beforeEach(() => resetDatabase(app));

  const get = (bearer: string, path: string) =>
    request(app.getHttpServer()).get(path).set('Authorization', bearer);

  it('orders by name then id, filters by status and paginates', async () => {
    const shop = await connectedCatalog(app, shopee, catalog);
    catalog.products = [
      product(3, 'Beta', 10),
      product(2, 'Alfa', 12),
      product(1, 'Beta', 9),
    ];
    await shop.sync();
    catalog.products = catalog.products.slice(0, 2);
    await shop.sync();
    const list = async (query: string) =>
      (await get(shop.bearer, `/catalog/products${query}`).expect(200))
        .body as {
        items: { itemId: string }[];
      };

    expect(await list('')).toMatchObject({ page: 1, pageSize: 20, total: 3 });
    expect((await list('')).items).toEqual([
      {
        itemId: '2',
        name: 'Alfa',
        status: 'NORMAL',
        minPrice: 12,
        totalStock: 2,
      },
      expect.objectContaining({ itemId: '1', status: 'INACTIVE' }),
      expect.objectContaining({ itemId: '3', status: 'NORMAL' }),
    ]);
    expect((await list('?status=active')).items.map((i) => i.itemId)).toEqual([
      '2',
      '3',
    ]);
    expect(await list('?status=inactive')).toMatchObject({
      total: 1,
      items: [{ itemId: '1' }],
    });
    expect(await list('?page=2&pageSize=2')).toMatchObject({
      total: 3,
      items: [{ itemId: '3' }],
    });
    expect((await list('?page=9')).items).toEqual([]);
    for (const query of ['?page=0', '?pageSize=101', '?status=banana']) {
      await get(shop.bearer, `/catalog/products${query}`).expect(400);
    }
  });
});
