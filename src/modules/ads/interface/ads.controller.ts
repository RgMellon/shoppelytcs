import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUserId } from '../../../common/auth/current-user.decorator';
import { PaginationDto } from '../../../common/http/pagination.dto';
import { UserThrottlerGuard } from '../../shopee.connection/interface/user-throttler.guard';
import { ShopeeAuthGuard } from '../../shopee.connection/interface/shopee-auth.guard';
import { GetAlertsUseCase } from '../application/use-cases/get-alerts.use-case';
import { freshnessDto } from './dto/freshness.dto';
import { GetBalanceUseCase } from '../application/use-cases/get-balance.use-case';
import { ListCampaignsUseCase } from '../application/use-cases/list-campaigns.use-case';
import { SummarizeAdsUseCase } from '../application/use-cases/summarize-ads.use-case';
import { campaignsDto, ListCampaignsDto } from './dto/campaigns.dto';
import { summaryDto } from './dto/summary.dto';
import { GetCampaignPerformanceUseCase } from '../application/use-cases/get-campaign-performance.use-case';
import { ListSyncLogsUseCase } from '../application/use-cases/list-sync-logs.use-case';
import { SyncAdsUseCase } from '../application/use-cases/sync-ads.use-case';
import { PerformanceDto } from './dto/performance.dto';
import { PeriodQueryDto } from './dto/period.dto';
import { SyncAdsDto } from './dto/sync-ads.dto';
import { SyncLogDto } from './dto/sync-log.dto';
import { CampaignIdPipe } from './pipes/campaign-id.pipe';

// Ad blockers drop URLs containing /ads/; 'ads' stays until the front moves.
@Controller(['marketing', 'ads'])
export class AdsController {
  constructor(
    private readonly syncAds: SyncAdsUseCase,
    private readonly getPerformance: GetCampaignPerformanceUseCase,
    private readonly listSyncLogs: ListSyncLogsUseCase,
    private readonly listCampaigns: ListCampaignsUseCase,
    private readonly summarizeAds: SummarizeAdsUseCase,
    private readonly getBalance: GetBalanceUseCase,
    private readonly getAlerts: GetAlertsUseCase,
  ) {}

  @UseGuards(ShopeeAuthGuard)
  @Post('sync')
  @HttpCode(200)
  async sync(
    @CurrentUserId() userId: string,
    @Body() body: SyncAdsDto,
  ): Promise<SyncLogDto> {
    return SyncLogDto.from(await this.syncAds.execute(userId, body.days));
  }

  @Get('sync/logs')
  async syncLogs(
    @CurrentUserId() userId: string,
    @Query() query: PaginationDto,
  ) {
    const page = await this.listSyncLogs.execute(userId, query);
    return { ...page, items: page.items.map((log) => SyncLogDto.from(log)) };
  }

  @Get('campaigns')
  async campaigns(
    @CurrentUserId() userId: string,
    @Query() query: ListCampaignsDto,
  ) {
    return campaignsDto(await this.listCampaigns.execute(userId, query));
  }

  @Get('summary')
  async summary(
    @CurrentUserId() userId: string,
    @Query() query: PeriodQueryDto,
  ) {
    return summaryDto(await this.summarizeAds.execute(userId, query.period));
  }

  @UseGuards(UserThrottlerGuard, ShopeeAuthGuard)
  @Get('balance')
  async balance(@CurrentUserId() userId: string) {
    const { balance, measuredAt } = await this.getBalance.execute(userId);
    return { balance, measuredAt: measuredAt.toISOString() };
  }

  @UseGuards(UserThrottlerGuard)
  @Get('alerts')
  async alerts(@CurrentUserId() userId: string) {
    const alerts = await this.getAlerts.execute(userId);
    return { ...alerts, ...freshnessDto(alerts) };
  }

  @Get('campaigns/:campaignId/performance')
  async performance(
    @CurrentUserId() userId: string,
    @Param('campaignId', CampaignIdPipe) campaignId: string,
    @Query() query: PeriodQueryDto,
  ): Promise<PerformanceDto> {
    return PerformanceDto.from(
      await this.getPerformance.execute(userId, campaignId, query.period),
    );
  }
}
