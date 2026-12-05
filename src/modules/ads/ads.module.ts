import { Logger, Module } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { type Pacer, sleep } from '../../common/shopee/pacer';
import { PacerModule, SHOPEE_PACER } from '../../common/shopee/pacer.module';
import { ConnectedShopQuery } from '../shopee.connection/application/connected-shop.query';
import { ShopeeShopGateway } from '../shopee.connection/application/shopee-shop.gateway';
import { ShopeeConnectionModule } from '../shopee.connection/shopee-connection.module';
import { AdAccess } from './application/ad-access';
import { GetAlertsUseCase } from './application/use-cases/get-alerts.use-case';
import { GetBalanceUseCase } from './application/use-cases/get-balance.use-case';
import { ListCampaignsUseCase } from './application/use-cases/list-campaigns.use-case';
import { SummarizeAdsUseCase } from './application/use-cases/summarize-ads.use-case';
import { GetCampaignPerformanceUseCase } from './application/use-cases/get-campaign-performance.use-case';
import { ListSyncLogsUseCase } from './application/use-cases/list-sync-logs.use-case';
import { SyncDueAdsUseCase } from './application/use-cases/sync-due-ads.use-case';
import { DailyAdsSyncScheduler } from './infra/scheduling/daily-ads-sync.scheduler';
import { SyncAdsUseCase } from './application/use-cases/sync-ads.use-case';
import { AD_REPOSITORY, type AdRepository } from './domain/ad.repository';
import { AD_SOURCE, type AdSource } from './domain/ad.source';
import { AdPrismaRepository } from './infra/persistence/ad.prisma.repository';
import { ShopeeAdApi } from './infra/shopee/shopee.ad-api';
import { AdsController } from './interface/ads.controller';
import { ReadAdSpendUseCase } from './application/use-cases/read-ad-spend.use-case';

@Module({
  imports: [ShopeeConnectionModule, PacerModule],
  controllers: [AdsController],
  providers: [
    DailyAdsSyncScheduler,
    {
      provide: SyncDueAdsUseCase,
      inject: [ConnectedShopQuery, SyncAdsUseCase],
      useFactory: (shops: ConnectedShopQuery, sync: SyncAdsUseCase) => {
        const logger = new Logger(SyncDueAdsUseCase.name);
        return new SyncDueAdsUseCase(shops, sync, (userId, error) =>
          logger.warn(`Ads sync skipped for user ${userId}: ${String(error)}`),
        );
      },
    },
    {
      provide: AD_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new AdPrismaRepository(prisma),
    },
    {
      provide: AD_SOURCE,
      inject: [ShopeeShopGateway, SHOPEE_PACER],
      useFactory: (gateway: ShopeeShopGateway, pacer: Pacer) =>
        new ShopeeAdApi(gateway, pacer, sleep),
    },
    {
      provide: AdAccess,
      inject: [ConnectedShopQuery],
      useFactory: (shops: ConnectedShopQuery) => new AdAccess(shops),
    },
    {
      provide: SyncAdsUseCase,
      inject: [AD_REPOSITORY, AD_SOURCE],
      useFactory: (ads: AdRepository, source: AdSource) =>
        new SyncAdsUseCase(ads, source),
    },
    {
      provide: ListSyncLogsUseCase,
      inject: [AD_REPOSITORY, AdAccess],
      useFactory: (ads: AdRepository, access: AdAccess) =>
        new ListSyncLogsUseCase(ads, access),
    },
    {
      provide: ListCampaignsUseCase,
      inject: [AD_REPOSITORY, AdAccess],
      useFactory: (ads: AdRepository, access: AdAccess) =>
        new ListCampaignsUseCase(ads, access),
    },
    {
      provide: SummarizeAdsUseCase,
      inject: [AD_REPOSITORY, AdAccess],
      useFactory: (ads: AdRepository, access: AdAccess) =>
        new SummarizeAdsUseCase(ads, access),
    },
    {
      provide: GetBalanceUseCase,
      inject: [AD_SOURCE],
      useFactory: (source: AdSource) => new GetBalanceUseCase(source),
    },
    {
      provide: GetAlertsUseCase,
      inject: [AD_REPOSITORY, AdAccess, AD_SOURCE],
      useFactory: (ads: AdRepository, access: AdAccess, source: AdSource) =>
        new GetAlertsUseCase(ads, access, source),
    },
    {
      provide: GetCampaignPerformanceUseCase,
      inject: [AD_REPOSITORY, AdAccess],
      useFactory: (ads: AdRepository, access: AdAccess) =>
        new GetCampaignPerformanceUseCase(ads, access),
    },
    {
      provide: ReadAdSpendUseCase,
      inject: [AD_REPOSITORY, AdAccess],
      useFactory: (ads: AdRepository, access: AdAccess) =>
        new ReadAdSpendUseCase(ads, access),
    },
  ],
  exports: [ReadAdSpendUseCase],
})
export class AdsModule {}
