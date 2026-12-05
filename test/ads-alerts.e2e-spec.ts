import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { AD_SOURCE } from '../src/modules/ads/domain/ad.source';
import { adsClient } from './support/ads-app';
import { createApp, resetDatabase, resetThrottle, signUp } from './support/app';
import { adDay, FakeAds } from './support/fake-ads';
import { FakeShopee } from './support/fake-shopee';

interface Alerts {
  complete: boolean;
  lastSyncedAt: string | null;
  failedCampaigns: number;
  balanceChecked: boolean;
  items: { type: string; campaignId?: string; reason: string }[];
}

describe('Ads alerts (e2e)', () => {
  let app: INestApplication<App>;
  const shopee = new FakeShopee();
  const ads = new FakeAds();
  let client: ReturnType<typeof adsClient>;

  beforeAll(async () => {
    await shopee.start();
    app = await createApp();
    client = adsClient(app, shopee, ads);
    const source = app.get<{ pause: (ms: number) => Promise<void> }>(
      AD_SOURCE,
      { strict: false },
    );
    source.pause = () => Promise.resolve();
  });
  afterAll(async () => {
    await app.close();
    await shopee.stop();
  });
  beforeEach(async () => {
    await resetDatabase(app);
    resetThrottle(app);
    shopee.calls = [];
    shopee.answer = ads.answer;
    ads.reset([
      { id: 900, days: { [adDay(1)]: { expense: 70 } } },
      { id: 901, status: 'paused', days: { [adDay(1)]: { expense: 7 } } },
    ]);
  });

  const alerts = (bearer: string) =>
    client.body<Alerts>(client.get(bearer, '/ads/alerts'));
  const types = (result: Alerts) =>
    result.items.map((item) => [item.type, item.campaignId]);

  async function synced() {
    const user = await client.connected();
    await client.sync(user.bearer, { days: 31 }).expect(200);
    return user;
  }

  it('lists the balance and the campaigns that need action', async () => {
    const { bearer } = await synced();
    ads.balance = { total_balance: 5, data_timestamp: 1_796_405_617 };

    const result = await alerts(bearer);

    expect(result).toMatchObject({
      complete: true,
      failedCampaigns: 0,
      balanceChecked: true,
    });
    expect(types(result)).toEqual([
      ['low_balance', undefined],
      ['low_roas', '900'],
      ['no_conversion', '900'],
    ]);
    expect(result.items[0]).toMatchObject({
      balance: 5,
      averageDailyExpense: 11,
      daysLeft: 0.45,
    });
    expect(result.lastSyncedAt).not.toBeNull();
  });

  it('keeps the campaign alerts when the balance cannot be read', async () => {
    const { bearer } = await synced();
    ads.balance = {};

    const result = await alerts(bearer);

    expect(result.balanceChecked).toBe(false);
    expect(result.items).toHaveLength(2);
  });

  it('keeps the campaign alerts when the shop must reconnect', async () => {
    const { bearer, userId } = await synced();
    await app.get(PrismaService).shopeeCredential.update({
      where: { userId },
      data: { expiresAt: new Date(0), refreshFailedAt: new Date() },
    });
    shopee.calls = [];

    const result = await alerts(bearer);

    expect(result.balanceChecked).toBe(false);
    expect(result.items).toHaveLength(2);
    expect(shopee.calls).toEqual([]);
  });

  it('never looks like all clear before anything was synced', async () => {
    const { bearer } = await client.connected();
    const nobody = await signUp(app, 'sem@loja.com');

    for (const user of [bearer, nobody.bearer]) {
      expect(await alerts(user)).toEqual({
        complete: false,
        lastSyncedAt: null,
        failedCampaigns: 0,
        balanceChecked: false,
        items: [],
      });
    }
  });

  it('needs a session and allows 10 calls a minute', async () => {
    await request(app.getHttpServer()).get('/ads/alerts').expect(401);
    const { bearer } = await client.connected();

    for (let call = 0; call < 10; call += 1) await alerts(bearer);
    shopee.calls = [];

    await client.get(bearer, '/ads/alerts').expect(429);
    expect(shopee.calls).toEqual([]);
  });
});
