import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { connectShop, createApp, resetDatabase, signUp } from './support/app';
import { FakeShopee, tokens } from './support/fake-shopee';

describe('Shopee connection (e2e)', () => {
  let app: INestApplication<App>;
  let ana: { userId: string; bearer: string };
  const shopee = new FakeShopee();
  const http = () => request(app.getHttpServer());
  const rows = () => app.get(PrismaService).shopeeCredential.findMany();
  const status = (bearer: string) =>
    http().get('/auth/shopee/status').set('Authorization', bearer).expect(200);

  beforeAll(() => shopee.start());
  afterAll(() => shopee.stop());
  beforeEach(async () => {
    app = await createApp();
    await resetDatabase(app);
    shopee.calls = [];
    shopee.answer = () => tokens(1);
    ana = await signUp(app, 'ana@loja.com');
  });
  afterEach(() => app.close());

  it.each(['/auth/shopee', '/auth/shopee/callback', '/auth/shopee/status'])(
    'answers 401 on %s without a session',
    async (path) => {
      await http().get(path).expect(401);
    },
  );

  it('connects a shop, storing the tokens encrypted', async () => {
    const response = await connectShop(app, ana.bearer);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ connected: true, shopId: '55' });
    expect(JSON.stringify(response.body)).not.toMatch(/access-1|refresh-1/);
    expect(shopee.calls).toMatchObject([
      {
        path: '/api/v2/auth/token/get',
        body: { code: 'the-code', shop_id: 55, partner_id: 1000 },
      },
    ]);
    const [row] = await rows();
    expect(row.accessToken).toMatch(/^v1:/);
    expect(row.refreshToken).toMatch(/^v1:/);
    expect(`${row.accessToken}${row.refreshToken}`).not.toMatch(
      /access-1|refresh-1/,
    );
    expect(row.expiresAt.getTime() - Date.now()).toBeGreaterThan(14_390_000);
    expect((await status(ana.bearer)).body).toEqual(response.body);
  });

  it('refuses an incomplete callback, a main account and a session as state', async () => {
    const callback = (query: Record<string, string>) =>
      http()
        .get('/auth/shopee/callback')
        .set('Authorization', ana.bearer)
        .query(query)
        .expect(400);

    expect((await callback({ code: 'c' })).body).toMatchObject({
      code: 'invalid_callback',
    });
    expect(
      (await callback({ code: 'c', main_account_id: '9' })).body,
    ).toMatchObject({ code: 'main_account_not_supported' });
    expect(
      (
        await callback({
          code: 'c',
          shop_id: '55',
          state: ana.bearer.slice('Bearer '.length),
        })
      ).body,
    ).toMatchObject({ code: 'invalid_state' });
    expect(shopee.calls).toHaveLength(0);
  });

  it('refuses a state used as a session', async () => {
    const issued = await http()
      .get('/auth/shopee')
      .set('Authorization', ana.bearer)
      .expect(200);
    const redirect = new URL((issued.body as { url: string }).url).searchParams;
    const state = new URL(redirect.get('redirect')!).searchParams.get('state');

    await http()
      .get('/auth/shopee/status')
      .set('Authorization', `Bearer ${state}`)
      .expect(401);
  });

  it('answers 400 when Shopee did not authorize the shop_id', async () => {
    const response = await connectShop(app, ana.bearer, 1);

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'shop_id_mismatch' });
    expect(await rows()).toHaveLength(0);
  });

  it.each([
    ['an error', { status: 403, body: { error: 'invalid_code' } }],
    ['a 500', { status: 500, body: {} }],
    ['no tokens', { body: { error: '' } }],
  ])('answers 502 to %s and keeps the credential', async (_, answer) => {
    await connectShop(app, ana.bearer);
    const before = await rows();
    shopee.answer = () => answer;

    const response = await connectShop(app, ana.bearer);

    expect(response.status).toBe(502);
    expect(response.body).toMatchObject({ code: 'shopee_request_failed' });
    expect(JSON.stringify(response.body)).not.toMatch(/the-code|sign=/);
    expect(await rows()).toEqual(before);
  });

  it('answers 502 when Shopee takes more than 10 seconds', async () => {
    shopee.answer = () => ({ ...tokens(1), delayMs: 11_000 });

    expect((await connectShop(app, ana.bearer)).status).toBe(502);
    expect(await rows()).toHaveLength(0);
  });

  it('moves a shop to the account that authorizes it', async () => {
    const bia = await signUp(app, 'bia@loja.com');
    await connectShop(app, ana.bearer);

    expect((await connectShop(app, bia.bearer)).status).toBe(200);

    expect(await rows()).toMatchObject([{ userId: bia.userId }]);
    expect((await status(ana.bearer)).body).toEqual({
      connected: false,
      needsReconnect: false,
      shopId: null,
      expiresAt: null,
    });
  });

  it.each([false, true])(
    'never links a shop twice when two accounts race (owned before: %s)',
    async (owned) => {
      const bia = await signUp(app, 'bia@loja.com');
      if (owned) {
        const caio = await signUp(app, 'caio@loja.com');
        await connectShop(app, caio.bearer);
      }
      shopee.answer = () => ({ ...tokens(2), delayMs: 200 });

      const responses = await Promise.all([
        connectShop(app, ana.bearer),
        connectShop(app, bia.bearer),
      ]);

      expect(await rows()).toHaveLength(1);
      for (const response of responses) {
        expect([200, 409]).toContain(response.status);
        if (response.status === 409) {
          expect(response.body).toMatchObject({
            code: 'shop_already_connected',
          });
        }
      }
    },
  );

  it('answers 409 to another shop on the same account', async () => {
    await connectShop(app, ana.bearer);

    const response = await connectShop(app, ana.bearer, 77);

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({
      code: 'different_shop_not_supported',
    });
    expect(shopee.calls).toHaveLength(1);
  });
});
