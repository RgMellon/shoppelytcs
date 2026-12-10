import { createHash } from 'node:crypto';
import { ExecutionContext, Injectable } from '@nestjs/common';
import { UserThrottlerGuard } from '../../shopee.connection/interface/user-throttler.guard';

@Injectable()
export class InsightsThrottlerGuard extends UserThrottlerGuard {
  protected generateKey(
    _context: ExecutionContext,
    suffix: string,
    name: string,
  ) {
    return createHash('sha256')
      .update(`insights-${name}-${suffix}`)
      .digest('hex');
  }
}
