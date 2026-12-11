import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AD_SOURCE } from '../src/modules/ads/domain/ad.source';
import { adsClient } from './support/ads-app';
import { createApp, resetDatabase, resetThrottle, signUp } from './support/app';
import { adDay, FakeAds } from './support/fake-ads';
import { FakeShopee } from './support/fake-shopee';

const PERFORMANCE = '/api/v2/ads/get_product_campaign_daily_performance';
const BALANCE = '/api/v2/ads/get_total_balance';

interface Row {
  campaignId: string;
  expense: number;
}

interface Totals {
  complete: boolean;
  lastSyncedAt: string | null;
  failedCampaigns: number;
  expense: number;
}

interface Campaigns extends Totals {
  items: Row[];
  total: number;
}

const campaigns = () => [
  {
    id: 900,
    status: 'paused',
    days: {
      [adDay(0)]: { expense: 0.1 },
      [adDay(10)]: { expense: 0.1, impression: 998 },
      [adDay(1)]: {
        expense: 0.1,
        impression: 2,
        clicks: 1,
        direct_order: 1,
        direct_gmv: 3,
      },
    },
  },
  { id: 901, status: 'ongoing', days: { [adDay(2)]: { expense: 7 } } },
  { id: 902, status: 'closed' },
  { id: 903, status: 'ended' },
];

describe('Ads queries (e2e)', () => {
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
    ads.reset(campaigns());
  });

  const list = (bearer: string, query = '') =>
    client.body<Campaigns>(client.get(bearer, `/ads/campaigns${query}`));
  const summary = (bearer: string, query = '') =>
    client.body<Totals>(client.get(bearer, `/ads/summary${query}`));
  const ids = (result: Campaigns) => result.items.map((row) => row.campaignId);

  async function synced(days = 30) {
    const user = await client.connected();
    await client.sync(user.bearer, { days }).expect(200);
    return user;
  }

  it('lists every campaign by spend, with the numbers of the period', async () => {
    const { bearer } = await synced();

    const result = await list(bearer);

    expect(ids(result)).toEqual(['901', '900', '902', '903']);
    expect(result).toMatchObject({
      period: '30d',
      from: adDay(29),
      to: adDay(0),
      complete: true,
      failedCampaigns: 0,
      total: 4,
      page: 1,
      pageSize: 20,
    });
    expect(result.items[1]).toMatchObject({
      status: 'paused',
      itemIds: ['1900'],
      budget: 15,
      endsAt: null,
      expense: 0.3,
      impressions: 1000,
      clicks: 1,
      ctr: 0.001,
      costPerClick: 0.3,
      directOrders: 1,
      directGmv: 3,
      directRoas: 10,
      directAcos: 0.1,
      directConversionRate: 1,
      directCostPerOrder: 0.3,
    });
    expect(result.items[2]).toMatchObject({ expense: 0, directRoas: null });
    expect((await list(bearer, '?period=today')).items[0]).toMatchObject({
      campaignId: '900',
      expense: 0.1,
    });
    expect(ids(await list(bearer, '?page=2&pageSize=3'))).toEqual(['903']);
  });

  it('answers the same under /marketing, which ad blockers allow', async () => {
    const { bearer } = await synced();

    const result = await client.body<Campaigns>(
      client.get(bearer, '/marketing/campaigns'),
    );

    expect(ids(result)).toEqual(ids(await list(bearer)));
  });

  it('filters by the exact status', async () => {
    const { bearer } = await synced();

    expect(ids(await list(bearer, '?status=paused'))).toEqual(['900']);
    expect(ids(await list(bearer, '?status=ended'))).toEqual(['903']);
    expect(ids(await list(bearer, '?status=banana'))).toEqual([]);
    for (const query of ['status=ENDED', 'status=', 'period=1y']) {
      await client.get(bearer, `/ads/campaigns?${query}`).expect(400);
    }
  });

  it('summarizes the shop as the sum of its campaigns', async () => {
    const { bearer } = await synced();

    expect(await summary(bearer)).toMatchObject({
      period: '30d',
      complete: true,
      expense: 7.3,
      impressions: 1000,
      clicks: 1,
      ctr: 0.001,
      costPerClick: 7.3,
      directOrders: 1,
      directGmv: 3,
      directRoas: 0.411,
      directAcos: 2.4333,
      directConversionRate: 1,
      directCostPerOrder: 7.3,
    });
    expect((await summary(bearer, '?period=7d')).expense).toBe(7.2);
    await client.get(bearer, '/ads/summary?period=1y').expect(400);
  });

  it('says when a period is not complete', async () => {
    const { bearer } = await synced(7);

    expect((await summary(bearer, '?period=7d')).complete).toBe(true);
    expect((await summary(bearer, '?period=today')).complete).toBe(true);
    const month = await summary(bearer);
    expect(month.complete).toBe(false);
    expect(month.lastSyncedAt).not.toBeNull();
  });

  it('counts a campaign as failed until its days are read again', async () => {
    const { bearer } = await synced(7);
    ads.error = (call) =>
      call.path === PERFORMANCE &&
      call.query.campaign_id_list.split(',').includes('901')
        ? 'error_param'
        : null;
    await client.sync(bearer, { days: 7 }).expect(200);

    expect(await list(bearer, '?period=7d')).toMatchObject({
      complete: false,
      failedCampaigns: 1,
    });
    const own = (id: number) =>
      client.body<Totals>(
        client.get(bearer, `/ads/campaigns/${id}/performance?period=7d`),
      );
    expect(await own(901)).toMatchObject({
      complete: false,
      failedCampaigns: 1,
    });
    expect(await own(900)).toMatchObject({
      complete: true,
      failedCampaigns: 0,
    });

    ads.error = () => null;
    await client.sync(bearer, { days: 7 }).expect(200);
    expect(await summary(bearer, '?period=7d')).toMatchObject({
      complete: true,
      failedCampaigns: 0,
    });
  });

  it('shows nothing of another account, and nothing without a shop', async () => {
    await synced();
    const other = await client.connected('bia@loja.com', 56);
    const nobody = await signUp(app, 'sem@loja.com');

    for (const { bearer } of [other, nobody]) {
      expect(await list(bearer)).toMatchObject({
        items: [],
        total: 0,
        complete: false,
        lastSyncedAt: null,
      });
      expect(await summary(bearer)).toMatchObject({
        expense: 0,
        directRoas: null,
        ctr: null,
        complete: false,
      });
      await client.get(bearer, '/ads/campaigns/900/performance').expect(404);
    }
  });

  it('asks Shopee for the balance each time', async () => {
    const { bearer } = await client.connected();
    ads.balance = { total_balance: 62.37, data_timestamp: 1_796_405_617 };

    const balance = await client.body<object>(
      client.get(bearer, '/ads/balance'),
    );

    expect(balance).toEqual({
      balance: 62.37,
      measuredAt: new Date(1_796_405_617_000).toISOString(),
    });
    expect(shopee.calls.map((call) => [call.method, call.path])).toEqual([
      ['GET', BALANCE],
    ]);
  });

  it.each([{}, { total_balance: '62' }, { total_balance: 62 }])(
    'answers 502 for a balance of %p, never zero',
    async (response) => {
      const { bearer } = await client.connected();
      ads.balance = response;

      const reply = await client.get(bearer, '/ads/balance').expect(502);

      expect(reply.body).toMatchObject({ code: 'shopee_request_failed' });
    },
  );

  it('refuses the balance without a shop and after 10 calls a minute', async () => {
    const nobody = await signUp(app, 'sem@loja.com');
    await client.get(nobody.bearer, '/ads/balance').expect(403);
    expect(shopee.calls).toEqual([]);
    await request(app.getHttpServer()).get('/ads/balance').expect(401);
    const { bearer } = await client.connected();

    for (let call = 0; call < 10; call += 1) {
      await client.get(bearer, '/ads/balance').expect(200);
    }
    shopee.calls = [];

    await client.get(bearer, '/ads/balance').expect(429);
    expect(shopee.calls).toEqual([]);
  });
});
