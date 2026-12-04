import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AuthenticatedUser } from '../../../common/auth/current-user.decorator';

/** Counts by account instead of by IP. */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected getTracker(request: Record<string, any>): Promise<string> {
    return Promise.resolve((request.user as AuthenticatedUser).userId);
  }
}
