import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { connectShop, signUp } from './app';
import type { FakeFlashSales } from './fake-flash-sales';
import type { FakeShopee } from './fake-shopee';

export function flashSalesClient(
  app: INestApplication<App>,
  shopee: FakeShopee,
  fake: FakeFlashSales,
) {
  async function connected(email = 'ana@loja.com', shopId = 55) {
    shopee.answer = (call) => fake.answer(call);
    const user = await signUp(app, email);
    const connection = await connectShop(app, user.bearer, shopId);
    expect(connection.status).toBe(200);
    shopee.calls = [];
    return user;
  }
  const call = (
    method: 'get' | 'post' | 'put',
    bearer: string,
    path: string,
  ) =>
    request(app.getHttpServer())[method](path).set('Authorization', bearer);
  const writes = () => shopee.calls.filter((sent) => sent.method === 'POST');
  return { connected, call, writes };
}
