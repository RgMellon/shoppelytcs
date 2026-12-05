import { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { DAY_MS } from '../src/common/calendar/sao-paulo-calendar';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { SHOPEE_PACER } from '../src/common/shopee/pacer.module';
import type { Pacer } from '../src/common/shopee/pacer';
import { AD_SOURCE } from '../src/modules/ads/domain/ad.source';
import type { PerformanceDto } from '../src/modules/ads/interface/dto/performance.dto';
import type { SyncLogDto } from '../src/modules/ads/interface/dto/sync-log.dto';
import { adsClient } from './support/ads-app';
import { createApp, resetDatabase, resetThrottle } from './support/app';
import { adDay, FakeAds, type FakeCampaign } from './support/fake-ads';
import { FakeShopee } from './support/fake-shopee';

const PERFORMANCE = '/api/v2/ads/get_product_campaign_daily_performance';
const SETTINGS = '/api/v2/ads/get_product_level_campaign_setting_info';
const LISTING = '/api/v2/ads/get_product_level_campaign_id_list';

const campaign = (id: number, rest: Partial<FakeCampaign> = {}) => ({
  id,
  days: { [adDay(1)]: { impression: 10, clicks: 1, expense: 2 } },
  ...rest,
});

interface Logs {
  items: SyncLogDto[];
  total: number;
  pageSize: number;
}

describe('Ads resync and partial failures (e2e)', () => {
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
    ads.reset([campaign(900), campaign(901)]);
  });
  afterEach(() => jest.restoreAllMocks());

  const prisma = () => app.get(PrismaService);
  const sync = (bearer: string, body: object = { days: 7 }) =>
    client.body<SyncLogDto>(client.sync(bearer, body));
  const performance = (bearer: string, id = 900) =>
    client.body<PerformanceDto>(
      client.get(bearer, `/ads/campaigns/${id}/performance?period=7d`),
    );
  const counts = async () => [
    await prisma().adCampaign.count(),
    await prisma().adDailyPerformance.count(),
  ];
  const calls = (path: string) =>
    shopee.calls.filter((call) => call.path === path);
  const unpaced = () =>
    jest
      .spyOn(app.get<Pacer>(SHOPEE_PACER, { strict: false }), 'wait')
      .mockResolvedValue();

  it('updates campaigns and days in place', async () => {
    const { bearer } = await client.connected();
    await sync(bearer);
    const before = await counts();
    ads.campaigns = [
      campaign(900, {
        status: 'paused',
        days: { [adDay(1)]: { clicks: 1, expense: 2, direct_order: 1 } },
      }),
      campaign(901),
    ];

    await sync(bearer);

    expect(await counts()).toEqual(before);
    const result = await performance(bearer);
    expect(result.campaign.status).toBe('paused');
    expect(result.days[5].directOrders).toBe(1);
  });

  it('keeps what it had when the settings cannot be read', async () => {
    const { bearer } = await client.connected();
    await sync(bearer);
    ads.error = (call) => (call.path === SETTINGS ? 'error_param' : null);

    const log = await sync(bearer);

    expect(log).toMatchObject({ status: 'partial', campaignsFailed: 2 });
    expect((await performance(bearer)).campaign).toMatchObject({
      status: 'ongoing',
      itemIds: ['1900'],
      budget: 15,
    });
  });

  it('isolates a refused campaign in at most 15 calls out of 66', async () => {
    ads.campaigns = Array.from({ length: 66 }, (_, index) =>
      campaign(index + 1),
    );
    const { bearer } = await client.connected();
    unpaced();
    ads.error = (call) =>
      call.path === PERFORMANCE &&
      call.query.campaign_id_list.split(',').includes('41')
        ? 'error_param'
        : null;

    const log = await sync(bearer);

    expect(log).toMatchObject({
      status: 'partial',
      listingComplete: true,
      campaignsSynced: 65,
      campaignsFailed: 1,
      errors: [
        {
          campaignId: '41',
          from: adDay(6),
          to: adDay(0),
          code: 'error_param',
        },
      ],
    });
    expect(calls(PERFORMANCE).length).toBeLessThanOrEqual(15);
  });

  it('fails a whole batch that got no answer, without splitting it', async () => {
    const { bearer } = await client.connected();
    unpaced();
    ads.error = (call) =>
      call.path === PERFORMANCE ? 'too_many_requests' : null;

    const log = await sync(bearer);

    expect(log).toMatchObject({ status: 'failed', campaignsFailed: 2 });
    expect(log.errors.map((error) => error.campaignId)).toEqual(['900', '901']);
    expect(calls(PERFORMANCE)).toHaveLength(4);
  });

  it('stops after 5 failures in a row', async () => {
    const { bearer } = await client.connected();
    unpaced();
    ads.error = (call) => (call.path === LISTING ? null : 'error_auth');

    const log = await sync(bearer, { days: 180 });

    expect(log).toMatchObject({ status: 'failed', listingComplete: false });
    expect(shopee.calls).toHaveLength(1 + 5 * 4);
  });

  it('ends the log when the listing fails, forgetting no campaign', async () => {
    const { bearer } = await client.connected();
    await sync(bearer);
    unpaced();
    shopee.answer = () => ({ body: { error: '', response: {} } });

    const log = await sync(bearer);

    expect(log).toMatchObject({
      status: 'failed',
      listingComplete: false,
      errors: [{ campaignId: null, code: 'unexpected_response' }],
    });
    expect(await prisma().adCampaign.count({ where: { isListed: true } })).toBe(
      2,
    );
  });

  it('keeps and flags a campaign that left the listing', async () => {
    const { bearer } = await client.connected();
    await sync(bearer);
    ads.campaigns = [campaign(900)];

    const refused = await sync(bearer);

    expect(refused).toMatchObject({
      status: 'partial',
      listingComplete: true,
      campaignsFound: 1,
      campaignsSynced: 1,
      errors: [
        {
          campaignId: '901',
          from: adDay(0),
          to: adDay(0),
          code: 'campaign_removed',
        },
      ],
    });
    expect((await performance(bearer, 901)).campaign.isListed).toBe(false);
    expect((await performance(bearer, 901)).days).toHaveLength(7);

    await prisma().adCampaign.updateMany({
      where: { campaignId: 901n },
      data: { syncedAt: new Date(Date.now() - 9 * DAY_MS) },
    });
    shopee.calls = [];
    expect((await sync(bearer)).errors).toEqual([]);
    expect(calls(PERFORMANCE)).toHaveLength(1);

    ads.campaigns = [campaign(900), campaign(901)];
    await sync(bearer);
    expect((await performance(bearer, 901)).campaign.isListed).toBe(true);
  });

  it('asks for a removed campaign apart and stores what still comes', async () => {
    const { bearer } = await client.connected();
    await sync(bearer);
    shopee.calls = [];
    shopee.answer = (call) => {
      if (call.path !== LISTING) return ads.answer(call);
      return {
        body: {
          error: '',
          response: {
            campaign_list: [{ campaign_id: 900, ad_type: 'manual' }],
            has_next_page: false,
          },
        },
      };
    };

    const log = await sync(bearer);

    expect(log).toMatchObject({ status: 'success', errors: [] });
    expect(
      calls(PERFORMANCE).map((call) => call.query.campaign_id_list),
    ).toEqual(['900', '901']);
  });

  it('stops when the connected shop changes, storing nothing after it', async () => {
    const { bearer, userId } = await client.connected();
    shopee.answer = (call) => {
      if (call.path !== PERFORMANCE) return ads.answer(call);
      return { ...ads.answer(call), delayMs: 300 };
    };
    const running = client.sync(bearer, { days: 7 }).then((reply) => reply);
    await until(() => calls(PERFORMANCE).length === 1);
    await prisma().shopeeCredential.update({
      where: { userId },
      data: { shopId: 77n },
    });

    const reply = await running;

    expect(reply.status).toBe(409);
    expect(await prisma().adDailyPerformance.count()).toBe(0);
    const stored = await prisma().adSyncLog.findFirstOrThrow();
    expect(stored.finishedAt).not.toBeNull();
    expect(stored.errors).toMatchObject([{ code: 'shopee_shop_changed' }]);
    expect(JSON.stringify([reply.body, stored.errors])).not.toMatch(
      /access-|sign=|test-partner-key/,
    );
  });

  it('runs one sync per user, with the log opened before Shopee', async () => {
    const { bearer } = await client.connected();
    ads.delayMs = 300;
    const first = client.sync(bearer, { days: 7 }).then((reply) => reply);
    await until(() => shopee.calls.length === 1);

    expect(await prisma().adSyncLog.findFirstOrThrow()).toMatchObject({
      status: null,
      finishedAt: null,
    });
    const second = await client.sync(bearer).expect(409);
    expect(second.body).toMatchObject({ code: 'sync_already_running' });
    expect((await first).status).toBe(200);
  });

  it('accepts a new sync after one that never ended', async () => {
    const { bearer, userId } = await client.connected();
    await prisma().adSyncLog.create({
      data: {
        userId,
        shopId: 55n,
        trigger: 'manual',
        syncedFrom: new Date(),
        syncedTo: new Date(),
      },
    });

    await client.sync(bearer, { days: 1 }).expect(200);
  });

  it('lists the logs of the connected shop, newest first', async () => {
    const { bearer } = await client.connected();
    await sync(bearer, { days: 1 });
    await sync(bearer, { days: 2 });

    const logs = await client.body<Logs>(client.get(bearer, '/ads/sync/logs'));

    expect(logs).toMatchObject({ total: 2, pageSize: 20 });
    expect(logs.items.map((log) => log.syncedFrom)).toEqual([
      adDay(1),
      adDay(0),
    ]);
    const second = await client.body<Logs>(
      client.get(bearer, '/ads/sync/logs?page=2&pageSize=1'),
    );
    expect(second.items.map((log) => log.syncedFrom)).toEqual([adDay(0)]);
    await client.get(bearer, '/ads/sync/logs?pageSize=101').expect(400);
    const other = await client.connected('bia@loja.com', 56);
    expect(
      await client.body<Logs>(client.get(other.bearer, '/ads/sync/logs')),
    ).toMatchObject({ total: 0, items: [] });
  });

  it.each([
    ['the listing', LISTING],
    ['the settings', SETTINGS],
    ['the performance', PERFORMANCE],
  ])(
    'stops at once when a renewed token is still refused on %s',
    async (_, path) => {
      const { bearer } = await client.connected();
      ads.error = (call) =>
        call.path === path ? 'invalid_acceess_token' : null;

      const reply = await client.sync(bearer, { days: 90 }).expect(502);

      expect(reply.body).toMatchObject({ code: 'shopee_request_failed' });
      expect(calls(path)).toHaveLength(2);
      expect(calls('/api/v2/auth/access_token/get')).toHaveLength(1);
      const log = await prisma().adSyncLog.findFirstOrThrow();
      expect(log).toMatchObject({ status: 'failed', listingComplete: false });
      expect(log.finishedAt).not.toBeNull();
      expect(log.errors).toMatchObject([{ code: 'invalid_acceess_token' }]);
    },
  );

  it('keeps the stored end date when a duration comes without one', async () => {
    const { bearer } = await client.connected();
    const lasting = (duration: object) => {
      shopee.answer = (call) => {
        const answer = ads.answer(call);
        if (call.path === SETTINGS) {
          const response = answer.body.response as {
            campaign_list: { common_info: Record<string, unknown> }[];
          };
          response.campaign_list[0].common_info.campaign_duration = duration;
        }
        return answer;
      };
    };
    lasting({ start_time: 1_771_297_200, end_time: 1_800_000_000 });
    await sync(bearer);
    lasting({});

    await sync(bearer);

    expect((await performance(bearer)).campaign.endsAt).toBe(
      new Date(1_800_000_000_000).toISOString(),
    );
  });

  it('does not call the alerts checked while settings cannot be read', async () => {
    const { bearer } = await client.connected();
    ads.error = (call) => (call.path === SETTINGS ? 'error_param' : null);
    await sync(bearer, { days: 40 });

    const alerts = await client.body<object>(client.get(bearer, '/ads/alerts'));

    expect(alerts).toMatchObject({ complete: false, failedCampaigns: 2 });
  });

  it.each([
    ['a failure that was pending', true],
    ['days nobody had read', false],
  ])('keeps %s when a removed campaign is refused', async (_, failedBefore) => {
    const { bearer } = await client.connected();
    unpaced();
    const old = (call: { path: string; query: Record<string, string> }) =>
      call.path === PERFORMANCE &&
      call.query.campaign_id_list.split(',').includes('901') &&
      call.query.end_date.split('-').reverse().join('-') < adDay(29);
    if (failedBefore) {
      ads.error = (call) => (old(call) ? 'error_param' : null);
      await sync(bearer, { days: 90 });
      ads.error = () => null;
    } else {
      await sync(bearer, { days: 1 });
    }
    shopee.answer = (call) => {
      if (call.path === LISTING) return onlyFirstListed();
      return old(call) ? { body: { error: 'error_param' } } : ads.answer(call);
    };

    await sync(bearer, { days: 90 });

    const result = await client.body<PerformanceDto>(
      client.get(bearer, '/ads/campaigns/901/performance?period=90d'),
    );
    expect(result).toMatchObject({ complete: false, failedCampaigns: 1 });
  });

  it('does not flag days a removed campaign had already been read', async () => {
    const { bearer, userId } = await client.connected();
    await sync(bearer);
    await prisma().adSyncLog.updateMany({
      where: { userId },
      data: { createdAt: new Date(Date.now() + DAY_MS) },
    });
    shopee.answer = (call) => {
      if (call.path === LISTING) return onlyFirstListed();
      return call.path === PERFORMANCE && call.query.campaign_id_list === '901'
        ? { body: { error: 'error_param' } }
        : ads.answer(call);
    };

    const log = await sync(bearer);

    expect(log.errors).toEqual([]);
  });

  function onlyFirstListed() {
    const response = {
      campaign_list: [{ campaign_id: 900, ad_type: 'manual' }],
      has_next_page: false,
    };
    return { body: { error: '', response } };
  }

  async function until(condition: () => boolean) {
    while (!condition()) await new Promise((done) => setTimeout(done, 10));
  }
});
