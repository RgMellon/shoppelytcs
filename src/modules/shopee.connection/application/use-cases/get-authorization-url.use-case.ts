import type { ConnectionState } from '../../domain/connection-state';
import type { ShopeeApi } from '../../domain/shopee.api';

export class GetAuthorizationUrlUseCase {
  constructor(
    private readonly api: ShopeeApi,
    private readonly state: ConnectionState,
    private readonly redirectUrl: string,
  ) {}

  async execute(userId: string): Promise<string> {
    const redirect = new URL(this.redirectUrl);
    redirect.searchParams.set('state', await this.state.issue(userId));
    return this.api.authorizationUrl(redirect.toString());
  }
}
