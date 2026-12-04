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
import { ShopeeAuthGuard } from '../../shopee.connection/interface/shopee-auth.guard';
import { GetCampaignPerformanceUseCase } from '../application/use-cases/get-campaign-performance.use-case';
import { ListSyncLogsUseCase } from '../application/use-cases/list-sync-logs.use-case';
import { SyncAdsUseCase } from '../application/use-cases/sync-ads.use-case';
import { PerformanceDto } from './dto/performance.dto';
import { PeriodQueryDto } from './dto/period.dto';
import { SyncAdsDto } from './dto/sync-ads.dto';
import { SyncLogDto } from './dto/sync-log.dto';
import { CampaignIdPipe } from './pipes/campaign-id.pipe';

@Controller('ads')
export class AdsController {
  constructor(
    private readonly syncAds: SyncAdsUseCase,
    private readonly getPerformance: GetCampaignPerformanceUseCase,
    private readonly listSyncLogs: ListSyncLogsUseCase,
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
