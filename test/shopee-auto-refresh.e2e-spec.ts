import { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import type { App } from 'supertest/types';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { ShopeeShopGateway } from '../src/modules/shopee.connection/application/shopee-shop.gateway';
import { RefreshDueCredentialsUseCase } from '../src/modules/shopee.connection/application/use-cases/refresh-due-credentials.use-case';
import { connectShop, createApp, resetDatabase, signUp } from './support/app';
import { FakeShopee, tokens } from './support/fake-shopee';

describe('Shopee automatic refresh (e2e)', () => {
  let app: INestApplication<App>;
  const shopee = new FakeShopee();
  const paths = () => shopee.calls.map((c) => c.path);

  beforeAll(() => shopee.start());
  afterAll(() => shopee.stop());
  beforeEach(async () => {
    app = await createApp();
    await resetDatabase(app);
    shopee.answer = () => tokens(1);
  });
  afterEach(() => app.close());

  const connect = async (email: string, shopId: number) => {
    const user = await signUp(app, email);
    shopee.answer = () => tokens(1, shopId);
    await connectShop(app, user.bearer, shopId);
    shopee.calls = [];
    return user;
  };
  const expireIn = (userId: string, ms: number) =>
    app.get(PrismaService).shopeeCredential.update({
      where: { userId },
      data: { expiresAt: new Date(Date.now() + ms) },
    });

  it('is scheduled every 5 minutes', () => {
    const [job] = [...app.get(SchedulerRegistry).getCronJobs().values()];
    const [first, second] = job.nextDates(2);

    expect(second.toMillis() - first.toMillis()).toBe(5 * 60_000);
  });

  it('refreshes only what is about to expire, past an unreadable row', async () => {
    const ana = await connect('ana@loja.com', 55);
    const bia = await connect('bia@loja.com', 66);
    const caio = await connect('caio@loja.com', 77);
    await expireIn(ana.userId, 60_000);
    await expireIn(bia.userId, 120_000);
    await expireIn(caio.userId, 60 * 60_000);
    await app.get(PrismaService).shopeeCredential.update({
      where: { userId: ana.userId },
      data: { refreshToken: 'garbage' },
    });
    shopee.answer = () => tokens(2);

    await app.get(RefreshDueCredentialsUseCase).execute();

    expect(shopee.calls).toMatchObject([
      { path: '/api/v2/auth/access_token/get', body: { shop_id: 66 } },
    ]);
  });

  it('refreshes and repeats a shop call with an invalid token', async () => {
    const ana = await connect('ana@loja.com', 55);
    shopee.answer = (call) => {
      if (call.path.endsWith('access_token/get')) return tokens(2);
      return call.query.access_token === 'access-2'
        ? { body: { error: '', shop_name: 'Loja' } }
        : { status: 403, body: { error: 'invalid_acceess_token' } };
    };

    await expect(
      app.get(ShopeeShopGateway, { strict: false }).request(ana.userId, {
        method: 'GET',
        path: '/api/v2/shop/get_shop_info',
      }),
    ).resolves.toMatchObject({ shop_name: 'Loja' });
    expect(paths()).toEqual([
      '/api/v2/shop/get_shop_info',
      '/api/v2/auth/access_token/get',
      '/api/v2/shop/get_shop_info',
    ]);
  });
});
