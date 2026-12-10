import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PrismaService } from '../../src/common/prisma/prisma.service';
import { connectShop, signUp } from './app';
import { adDay, FakeAds } from './fake-ads';
import { FakeCatalog } from './fake-catalog';
import { daysAgo, FakeOrders } from './fake-orders';
import { type FakeCall, type FakeShopee, tokens } from './fake-shopee';

export const COST_BODY = {
  filamentGrams: 50,
  filamentPricePerKg: 70,
  energyCost: 1.5,
  packagingCost: 2,
  failureReserve: 0.5,
};

export class ProfitabilityShop {
  readonly catalog = new FakeCatalog();
  readonly orders = new FakeOrders();
  readonly ads = new FakeAds();
  private app!: INestApplication<App>;

  constructor(private readonly shopee: FakeShopee) {}

  attach(app: INestApplication<App>) {
    this.app = app;
  }

  reset() {
    this.catalog.products = [
      {
        id: 100,
        name: 'Vaso',
        models: [{ id: 11, name: 'Azul', price: 50, stock: 5 }],
      },
    ];
    this.orders.orders = [
      {
        sn: 'A',
        status: 'COMPLETED',
        createdAt: daysAgo(3),
        items: [{ itemId: 100, modelId: 11, quantity: 10, price: 50 }],
      },
    ];
    this.ads.reset([
      {
        id: 1,
        itemId: 100,
        days: { [adDay(2)]: { expense: 80, direct_gmv: 160, direct_order: 2 } },
      },
    ]);
  }

  get = (bearer: string, path: string) =>
    request(this.app.getHttpServer()).get(path).set('Authorization', bearer);

  async body<T>(bearer: string, path: string) {
    return (await this.get(bearer, path).expect(200)).body as T;
  }

  async connected(email = 'ana@loja.com', shopId = 55) {
    this.shopee.answer = (call) =>
      call.path === '/api/v2/auth/token/get'
        ? tokens(1, shopId)
        : this.answer(call);
    const user = await signUp(this.app, email);
    const connection = await connectShop(this.app, user.bearer, shopId);
    expect(connection.status).toBe(200);
    return user;
  }

  async synced() {
    const user = await this.connected();
    await this.post(user.bearer, '/catalog/sync', {});
    await this.post(user.bearer, '/orders/sync', { days: 90 });
    await this.syncAds(user.bearer);
    await request(this.app.getHttpServer())
      .put('/catalog/products/100/variants/11/cost')
      .set('Authorization', user.bearer)
      .send(COST_BODY)
      .expect(200);
    return user;
  }

  syncAds(bearer: string) {
    return this.post(bearer, '/ads/sync', { days: 91 });
  }

  async rows() {
    const prisma = this.app.get(PrismaService);
    return Promise.all([
      prisma.product.findMany({ orderBy: { id: 'asc' } }),
      prisma.order.findMany({ orderBy: { id: 'asc' } }),
      prisma.adCampaign.findMany({ orderBy: { id: 'asc' } }),
      prisma.profitabilitySnapshot.count(),
    ]);
  }

  private post(bearer: string, path: string, body: object) {
    return request(this.app.getHttpServer())
      .post(path)
      .set('Authorization', bearer)
      .send(body)
      .expect(200);
  }

  private answer(call: FakeCall) {
    if (call.path.includes('/product/')) return this.catalog.answer(call);
    if (call.path.includes('/order/')) return this.orders.answer(call);
    return this.ads.answer(call);
  }
}
