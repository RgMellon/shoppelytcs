import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { connectShop, signUp } from './app';
import type { FakeAds } from './fake-ads';
import { type FakeShopee, tokens } from './fake-shopee';

export function adsClient(
  app: INestApplication<App>,
  shopee: FakeShopee,
  ads: FakeAds,
) {
  const get = (bearer: string, path: string) =>
    request(app.getHttpServer()).get(path).set('Authorization', bearer);
  const sync = (bearer: string, body: object = {}) =>
    request(app.getHttpServer())
      .post('/ads/sync')
      .set('Authorization', bearer)
      .send(body);
  async function connected(email = 'ana@loja.com', shopId = 55) {
    shopee.answer = (call) =>
      call.path === '/api/v2/auth/token/get'
        ? tokens(1, shopId)
        : ads.answer(call);
    const user = await signUp(app, email);
    const connection = await connectShop(app, user.bearer, shopId);
    expect(connection.status).toBe(200);
    shopee.calls = [];
    return user;
  }
  async function body<T>(test: request.Test): Promise<T> {
    return (await test.expect(200)).body as T;
  }
  return { get, sync, connected, body };
}
