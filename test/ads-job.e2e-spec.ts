import { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import type { App } from 'supertest/types';
import { DAY_MS } from '../src/common/calendar/sao-paulo-calendar';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { SyncDueAdsUseCase } from '../src/modules/ads/application/use-cases/sync-due-ads.use-case';
import type { SyncLogDto } from '../src/modules/ads/interface/dto/sync-log.dto';
import { adsClient } from './support/ads-app';
import { createApp, resetDatabase, resetThrottle } from './support/app';
import { adDay, FakeAds } from './support/fake-ads';
import { FakeShopee } from './support/fake-shopee';

interface Logs {
  items: SyncLogDto[];
}

describe('Ads daily job (e2e)', () => {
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
    ads.reset([{ id: 900 }]);
  });

  const job = () => app.get(SyncDueAdsUseCase, { strict: false }).execute();
  const logs = async (bearer: string) =>
    (await client.body<Logs>(client.get(bearer, '/ads/sync/logs'))).items;

  async function ageLogs(days: number) {
    const prisma = app.get(PrismaService);
    for (const log of await prisma.adSyncLog.findMany()) {
      const back = (date: Date) => new Date(date.getTime() - days * DAY_MS);
      await prisma.adSyncLog.update({
        where: { id: log.id },
        data: {
          createdAt: back(log.createdAt),
          syncedFrom: back(log.syncedFrom),
          syncedTo: back(log.syncedTo),
        },
      });
    }
  }

  it('is scheduled for 02:00 in Sao Paulo and did not run at start', async () => {
    const cron = app
      .get(SchedulerRegistry, { strict: false })
      .getCronJob('ads-daily-sync');

    expect(cron.cronTime.source).toBe('0 2 * * *');
    expect(cron.cronTime.timeZone).toBe('America/Sao_Paulo');
    expect(await app.get(PrismaService).adSyncLog.count()).toBe(0);
  });

  it('reads from D-8 to D-1 for each connected account', async () => {
    const ana = await client.connected();
    const bia = await client.connected('bia@loja.com', 56);
    shopee.answer = ads.answer;

    await job();

    for (const { bearer } of [ana, bia]) {
      expect(await logs(bearer)).toMatchObject([
        {
          trigger: 'scheduled',
          status: 'success',
          syncedFrom: adDay(8),
          syncedTo: adDay(1),
        },
      ]);
    }
  });

  it('logs an account that must reconnect and goes on to the next', async () => {
    const ana = await client.connected();
    const bia = await client.connected('bia@loja.com', 56);
    await app.get(PrismaService).shopeeCredential.update({
      where: { userId: ana.userId },
      data: { expiresAt: new Date(0), refreshFailedAt: new Date() },
    });
    shopee.answer = ads.answer;
    shopee.calls = [];

    await job();

    expect(await logs(ana.bearer)).toMatchObject([
      {
        trigger: 'scheduled',
        status: 'failed',
        errors: [{ code: 'shopee_reconnect_required' }],
      },
    ]);
    expect((await logs(bia.bearer))[0].status).toBe('success');
    expect(shopee.calls.every((call) => call.query.shop_id === '56')).toBe(
      true,
    );
  });

  it('skips an account that is already syncing', async () => {
    const { bearer } = await client.connected();
    ads.delayMs = 300;
    const manual = client.sync(bearer, { days: 1 }).then((reply) => reply);
    while (!shopee.calls.length) {
      await new Promise((done) => setTimeout(done, 10));
    }

    await job();
    await manual;

    expect(await logs(bearer)).toHaveLength(1);
  });

  it.each(['job', 'manual sync'])(
    'recovers missed days by the %s',
    async (by) => {
      const { bearer } = await client.connected();
      await client.sync(bearer, { days: 10 }).expect(200);
      await ageLogs(20);

      if (by === 'job') await job();
      else await client.sync(bearer, { days: 7 }).expect(200);

      expect((await logs(bearer))[0]).toMatchObject({
        syncedFrom: adDay(20),
        syncedTo: adDay(by === 'job' ? 1 : 0),
      });
    },
  );
});
