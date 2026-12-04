import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PrismaService } from '../src/common/prisma/prisma.service';
import type { Pacer } from '../src/common/shopee/pacer';
import { SHOPEE_PACER } from '../src/common/shopee/pacer.module';
import type { PerformanceDto } from '../src/modules/ads/interface/dto/performance.dto';
import type { SyncLogDto } from '../src/modules/ads/interface/dto/sync-log.dto';
import { adsClient } from './support/ads-app';
import { createApp, resetDatabase, resetThrottle, signUp } from './support/app';
import { adDay, FakeAds, type FakeCampaign } from './support/fake-ads';
import { FakeShopee } from './support/fake-shopee';

const vase: FakeCampaign = {
  id: 900,
  name: 'Vaso',
  itemId: 100,
  budget: 27.34,
  days: {
    [adDay(1)]: {
      impression: 1211,
      clicks: 31,
      expense: 6.01,
      direct_order: 1,
      broad_order: 2,
      direct_order_amount: 3,
      broad_order_amount: 5,
      direct_gmv: 20.9,
      broad_gmv: 41.8,
    },
  },
};

const PERFORMANCE = '/api/v2/ads/get_product_campaign_daily_performance';
const SETTINGS = '/api/v2/ads/get_product_level_campaign_setting_info';

describe('Ads sync (e2e)', () => {
  let app: INestApplication<App>;
  const shopee = new FakeShopee();
  const ads = new FakeAds();
  let client: ReturnType<typeof adsClient>;

  beforeAll(async () => {
    await shopee.start();
    app = await createApp();
    client = adsClient(app, shopee, ads);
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
    ads.reset([vase]);
  });

  const performance = (bearer: string, query = '', id = 900) =>
    client.body<PerformanceDto>(
      client.get(bearer, `/ads/campaigns/${id}/performance${query}`),
    );

  it('syncs a period and shows the campaign day by day', async () => {
    const { bearer } = await client.connected();

    const log = await client.body<SyncLogDto>(client.sync(bearer));

    expect(log).toMatchObject({
      trigger: 'manual',
      status: 'success',
      listingComplete: true,
      syncedFrom: adDay(29),
      syncedTo: adDay(0),
      campaignsFound: 1,
      campaignsSynced: 1,
      campaignsFailed: 0,
      errors: [],
    });
    expect(log.finishedAt).not.toBeNull();
    const result = await performance(bearer, '?period=7d');
    expect(result).toMatchObject({
      period: '7d',
      from: adDay(6),
      to: adDay(0),
      campaign: {
        campaignId: '900',
        name: 'Vaso',
        adType: 'manual',
        placement: 'all',
        status: 'ongoing',
        itemIds: ['100'],
        isListed: true,
        budget: 27.34,
        startsAt: new Date(1_771_297_200_000).toISOString(),
        endsAt: null,
      },
    });
    expect(result.days.map((day) => day.date)).toEqual(
      [6, 5, 4, 3, 2, 1, 0].map(adDay),
    );
    expect(result.days[5]).toEqual({
      date: adDay(1),
      impressions: 1211,
      clicks: 31,
      ctr: 0.0256,
      expense: 6.01,
      costPerClick: 0.19,
      directOrders: 1,
      directItems: 3,
      directGmv: 20.9,
      directRoas: 3.4775,
      directAcos: 0.2876,
      directConversionRate: 0.0323,
      directCostPerOrder: 6.01,
      broadOrders: 2,
      broadItems: 5,
      broadGmv: 41.8,
      broadRoas: 6.9551,
      broadAcos: 0.1438,
      broadConversionRate: 0.0645,
      broadCostPerOrder: 3.01,
    });
    expect((await performance(bearer, '?period=today')).days).toHaveLength(1);
    expect((await performance(bearer)).days).toHaveLength(30);
    expect((await performance(bearer, '?period=90d')).days).toHaveLength(30);
  });

  it.each([0, 181, 1.5, 'abc', null])(
    'refuses days = %p without calling Shopee',
    async (days) => {
      const { bearer } = await client.connected();

      await client.sync(bearer, { days }).expect(400);

      expect(shopee.calls).toEqual([]);
    },
  );

  it('asks for campaigns in batches of 100 and windows of 30 days', async () => {
    ads.campaigns = Array.from({ length: 150 }, (_, index) => ({
      id: index + 1,
    }));
    ads.pageSize = 90;
    const { bearer } = await client.connected();

    const log = await client.body<SyncLogDto>(
      client.sync(bearer, { days: 31 }),
    );

    expect(log).toMatchObject({ campaignsFound: 150, campaignsSynced: 150 });
    const sizes = (path: string) =>
      shopee.calls
        .filter((call) => call.path === path)
        .map((call) => call.query.campaign_id_list.split(',').length);
    expect(sizes(SETTINGS)).toEqual([100, 50]);
    expect(sizes(PERFORMANCE)).toEqual([100, 50, 100, 50]);
    expect(shopee.calls.slice(0, 2).map((call) => call.query.offset)).toEqual([
      '0',
      '90',
    ]);
    expect(shopee.calls[0].query.limit).toBe('5000');
    const first = shopee.calls.find((call) => call.path === PERFORMANCE)!;
    expect(first.query.start_date).toBe(
      adDay(30).split('-').reverse().join('-'),
    );
  });

  it('reads nothing more when the shop has no campaign', async () => {
    ads.campaigns = [];
    const { bearer } = await client.connected();

    const log = await client.body<SyncLogDto>(client.sync(bearer));

    expect(log).toMatchObject({ status: 'success', campaignsFound: 0 });
    expect(shopee.calls).toHaveLength(1);
  });

  it('calls only read endpoints, 200 ms apart', async () => {
    const { bearer } = await client.connected();
    const waits = jest.spyOn(
      app.get<Pacer>(SHOPEE_PACER, { strict: false }),
      'wait',
    );

    await client.sync(bearer).expect(200);

    expect(shopee.calls.map((call) => [call.method, call.path])).toEqual([
      ['GET', '/api/v2/ads/get_product_level_campaign_id_list'],
      ['GET', SETTINGS],
      ['GET', PERFORMANCE],
    ]);
    expect(shopee.calls[1].query.info_type_list).toBe('1');
    expect(waits.mock.calls).toEqual([[200], [200], [200]]);
    waits.mockRestore();
  });

  it('writes nothing of a campaign whose window came incomplete', async () => {
    const { bearer } = await client.connected();
    shopee.answer = (call) => {
      const answer = ads.answer(call);
      if (call.path === PERFORMANCE) {
        const response = answer.body.response as {
          campaign_list: { metrics_list: unknown[] }[];
        };
        response.campaign_list[0].metrics_list.pop();
      }
      return answer;
    };

    const log = await client.body<SyncLogDto>(client.sync(bearer));

    expect(log).toMatchObject({
      status: 'failed',
      campaignsSynced: 0,
      campaignsFailed: 1,
      errors: [
        {
          campaignId: '900',
          from: adDay(29),
          to: adDay(0),
          code: 'invalid_performance',
        },
      ],
    });
    expect((await performance(bearer)).days).toEqual([]);
  });

  it('refuses to sync without a shop, creating no log', async () => {
    const { bearer } = await signUp(app, 'sem@loja.com');

    const refused = await client.sync(bearer).expect(403);

    expect(refused.body).toMatchObject({ code: 'shopee_not_connected' });
    expect(shopee.calls).toEqual([]);
    expect(await app.get(PrismaService).adSyncLog.count()).toBe(0);
  });

  it('answers 400 for a bad period or id and 404 for an unknown one', async () => {
    const { bearer } = await client.connected();
    await client.sync(bearer).expect(200);

    await client
      .get(bearer, '/ads/campaigns/900/performance?period=1y')
      .expect(400);
    for (const id of ['abc', '0', '-1', '9223372036854775808']) {
      await client.get(bearer, `/ads/campaigns/${id}/performance`).expect(400);
    }
    const missing = await client
      .get(bearer, '/ads/campaigns/901/performance')
      .expect(404);
    expect(missing.body).toMatchObject({ code: 'campaign_not_found' });
    await request(app.getHttpServer())
      .get('/ads/campaigns/900/performance')
      .expect(401);
  });
});
