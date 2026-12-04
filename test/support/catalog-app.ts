import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { connectShop, signUp } from './app';
import type { FakeCatalog } from './fake-catalog';
import { type FakeShopee, tokens } from './fake-shopee';

export async function connectedCatalog(
  app: INestApplication<App>,
  shopee: FakeShopee,
  catalog: FakeCatalog,
  email = 'ana@loja.com',
  shopId = 55,
) {
  shopee.answer = (call) =>
    call.path === '/api/v2/auth/token/get'
      ? tokens(1, shopId)
      : catalog.answer(call);
  const user = await signUp(app, email);
  const connection = await connectShop(app, user.bearer, shopId);
  expect(connection.status).toBe(200);
  shopee.calls = [];
  return {
    ...user,
    sync: () =>
      request(app.getHttpServer())
        .post('/catalog/sync')
        .set('Authorization', user.bearer)
        .expect(200),
  };
}
