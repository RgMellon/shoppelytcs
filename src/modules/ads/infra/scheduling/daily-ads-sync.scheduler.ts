import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { TIME_ZONE } from '../../../../common/calendar/sao-paulo-calendar';
import { SyncDueAdsUseCase } from '../../application/use-cases/sync-due-ads.use-case';

@Injectable()
export class DailyAdsSyncScheduler {
  constructor(private readonly syncDue: SyncDueAdsUseCase) {}

  @Cron('0 2 * * *', { name: 'ads-daily-sync', timeZone: TIME_ZONE })
  run() {
    return this.syncDue.execute();
  }
}
