import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SyncDueOrdersUseCase } from '../../application/use-cases/sync-due-orders.use-case';
import { TIME_ZONE } from '../../../../common/calendar/sao-paulo-calendar';

export const DAILY_SYNC_JOB = 'orders-daily-sync';

@Injectable()
export class DailySyncScheduler {
  constructor(private readonly syncDue: SyncDueOrdersUseCase) {}

  @Cron('0 2 * * *', { name: DAILY_SYNC_JOB, timeZone: TIME_ZONE })
  run() {
    return this.syncDue.execute();
  }
}
