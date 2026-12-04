import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { TokenCipher } from '../src/modules/shopee.connection/infra/persistence/token-cipher';
import { connectShop, createApp, resetDatabase, signUp } from './support/app';
import { FakeShopee, tokens } from './support/fake-shopee';

describe('Shopee refresh (e2e)', () => {
  let app: INestApplication<App>;
  let ana: { userId: string; bearer: string };
  const shopee = new FakeShopee();
  const refresh = () =>
    request(app.getHttpServer())
      .post('/auth/shopee/refresh')
      .set('Authorization', ana.bearer)
      .then((response) => response);
  const plain = (stored: string) =>
    new TokenCipher(
      Buffer.from(process.env.SHOPEE_TOKEN_ENCRYPTION_KEY!, 'base64'),
    ).decrypt(stored);
  const row = () => app.get(PrismaService).shopeeCredential.findFirstOrThrow();
  const refreshCalls = () =>
    shopee.calls.filter((c) => c.path === '/api/v2/auth/access_token/get');

  beforeAll(() => shopee.start());
  afterAll(() => shopee.stop());
  beforeEach(async () => {
    app = await createApp();
    await resetDatabase(app);
    shopee.answer = () => tokens(1);
    ana = await signUp(app, 'ana@loja.com');
  });
  afterEach(() => app.close());

  const connected = async () => {
    await connectShop(app, ana.bearer);
    shopee.calls = [];
  };

  it('answers 404 without a shop', async () => {
    const response = await refresh();

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: 'shopee_not_connected' });
  });

  it('rotates the pair', async () => {
    await connected();
    const before = await row();
    shopee.answer = () => tokens(2);

    const response = await refresh();

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ needsReconnect: false });
    expect(JSON.stringify(response.body)).not.toMatch(/access-2|refresh-2/);
    expect(refreshCalls()).toMatchObject([
      { body: { refresh_token: 'refresh-1', shop_id: 55, partner_id: 1000 } },
    ]);
    expect((await row()).refreshToken).not.toBe(before.refreshToken);
  });

  it.each([
    ['an error', { status: 403, body: { error: 'shop_no_linked' } }, true],
    ['a 500 with error', { status: 500, body: { error: 'boom' } }, true],
    ['a 500 without error', { status: 500, body: {} }, false],
    ['11 seconds of silence', { ...tokens(2), delayMs: 11_000 }, false],
  ])('answers 502 to %s (marks: %#)', async (_, answer, marks) => {
    await connected();
    const before = await row();
    shopee.answer = () => answer;

    const response = await refresh();

    expect(response.status).toBe(502);
    expect(response.body).toMatchObject({ code: 'shopee_refresh_failed' });
    const after = await row();
    expect(after.refreshFailedAt !== null).toBe(marks);
    // Marking rewrites the row under a new IV: compare the tokens themselves.
    expect(plain(after.refreshToken)).toBe(plain(before.refreshToken));
  });

  it('saves a pair that took 9 seconds and shares it with a waiter', async () => {
    await connected();
    const before = await row();
    shopee.answer = () => ({ ...tokens(2), delayMs: 9_000 });

    const responses = await Promise.all([refresh(), refresh()]);

    expect(responses.map((r) => r.status)).toEqual([200, 200]);
    expect(refreshCalls()).toHaveLength(1);
    expect((await row()).refreshToken).not.toBe(before.refreshToken);
  });

  it('never answers 500 to refreshes queued behind a silent Shopee', async () => {
    await connected();
    const before = await row();
    shopee.answer = () =>
      refreshCalls().length <= 3
        ? { ...tokens(2), delayMs: 11_000 }
        : { ...tokens(3), delayMs: 1_000 };

    const responses = await Promise.all(
      [0, 100, 200, 300].map(async (ms) => {
        await new Promise((r) => setTimeout(r, ms));
        return refresh();
      }),
    );

    expect(responses.map((r) => r.status)).toEqual([502, 502, 502, 502]);
    // The last two waited too long to be sure a new pair could still be saved.
    expect(refreshCalls()).toHaveLength(2);
    expect(plain((await row()).refreshToken)).toBe(plain(before.refreshToken));
  }, 40_000);

  it('lets a shop be reconnected when its stored tokens cannot be read', async () => {
    await connected();
    const foreign = new TokenCipher(Buffer.alloc(32, 9));
    await app.get(PrismaService).shopeeCredential.updateMany({
      data: {
        accessToken: foreign.encrypt('a'),
        refreshToken: foreign.encrypt('r'),
      },
    });
    const status = () =>
      request(app.getHttpServer())
        .get('/auth/shopee/status')
        .set('Authorization', ana.bearer)
        .expect(200);

    expect((await status()).body).toMatchObject({
      connected: true,
      needsReconnect: true,
    });
    expect((await refresh()).status).toBe(502);
    expect(refreshCalls()).toHaveLength(0);

    expect((await connectShop(app, ana.bearer)).status).toBe(200);
    expect((await status()).body).toMatchObject({ needsReconnect: false });
    expect(plain((await row()).refreshToken)).toBe('refresh-1');
  });

  it('saves the pair in flight before the app closes', async () => {
    await connected();
    const before = await row();
    shopee.answer = () => ({ ...tokens(2), delayMs: 1_000 });
    await app.listen(0);
    const pending = refresh();
    while (!refreshCalls().length) await new Promise((r) => setTimeout(r, 20));

    await app.close();

    expect((await pending).status).toBe(200);
    app = await createApp();
    expect((await row()).refreshToken).not.toBe(before.refreshToken);
  });

  it('answers 429 to the 6th refresh of an account in a minute', async () => {
    await connected();
    for (let i = 0; i < 5; i++) expect((await refresh()).status).toBe(200);

    expect((await refresh()).status).toBe(429);
    const bia = await signUp(app, 'bia@loja.com');
    await request(app.getHttpServer())
      .post('/auth/shopee/refresh')
      .set('Authorization', bia.bearer)
      .expect(404);
  });
});
