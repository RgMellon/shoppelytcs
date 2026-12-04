import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { RefreshDueCredentialsUseCase } from '../../application/use-cases/refresh-due-credentials.use-case';

@Injectable()
export class RefreshDueScheduler {
  constructor(private readonly refreshDue: RefreshDueCredentialsUseCase) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  run() {
    return this.refreshDue.execute();
  }
}
