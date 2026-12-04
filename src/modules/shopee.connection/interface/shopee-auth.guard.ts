import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/auth/current-user.decorator';
import { CheckSyncAccessUseCase } from '../application/use-cases/check-sync-access.use-case';

/** For routes that sync with Shopee. Runs after the global session guard. */
@Injectable()
export class ShopeeAuthGuard implements CanActivate {
  constructor(private readonly checkAccess: CheckSyncAccessUseCase) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { user } = context
      .switchToHttp()
      .getRequest<{ user: AuthenticatedUser }>();
    await this.checkAccess.execute(user.userId);
    return true;
  }
}
