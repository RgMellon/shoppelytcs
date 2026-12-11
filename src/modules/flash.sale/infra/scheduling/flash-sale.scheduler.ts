import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { TIME_ZONE } from '../../../../common/calendar/sao-paulo-calendar';
import { RunDueFlashSalesUseCase } from '../../application/use-cases/run-due-flash-sales.use-case';

export const FLASH_SALE_JOB = 'flash-sale-repeat';

@Injectable()
export class FlashSaleScheduler {
  constructor(private readonly runDue: RunDueFlashSalesUseCase) {}

  @Cron('0 10,14,18 * * *', { name: FLASH_SALE_JOB, timeZone: TIME_ZONE })
  run() {
    return this.runDue.execute();
  }
}
