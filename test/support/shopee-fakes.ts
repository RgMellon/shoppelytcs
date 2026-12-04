import type { ConnectionState } from '../../src/modules/shopee.connection/domain/connection-state';
import type { ShopeeCredential } from '../../src/modules/shopee.connection/domain/shopee-credential.entity';
import type {
  Locked,
  ShopeeCredentialRepository,
} from '../../src/modules/shopee.connection/domain/shopee-credential.repository';
import type {
  AuthorizedTokens,
  ShopAccess,
  ShopeeApi,
  ShopRequest,
  TokenPair,
} from '../../src/modules/shopee.connection/domain/shopee.api';

export class InMemoryCredentials implements ShopeeCredentialRepository {
  readonly rows = new Map<string, ShopeeCredential>();
  private queue: Promise<unknown> = Promise.resolve();

  listShops() {
    return Promise.resolve(
      [...this.rows.values()].map(({ userId, shopId }) => ({ userId, shopId })),
    );
  }

  listExpiringBefore(limit: Date) {
    return Promise.resolve(
      [...this.rows.values()].filter((row) => row.expiresAt < limit),
    );
  }

  withLock<T>(
    userId: string,
    work: (credential: ShopeeCredential | null) => Promise<Locked<T>>,
  ): Promise<T> {
    const run = this.queue.then(async () => {
      const { save, result } = await work(await this.findByUserId(userId));
      if (save) this.rows.set(userId, { ...save });
      return result;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  findByUserId(userId: string) {
    const row = this.rows.get(userId);
    return Promise.resolve(row ? { ...row } : null);
  }

  connect(credential: ShopeeCredential) {
    for (const [userId, row] of this.rows) {
      if (row.shopId === credential.shopId) this.rows.delete(userId);
    }
    this.rows.set(credential.userId, { ...credential });
    return Promise.resolve();
  }
}

export class FakeShopeeApi implements ShopeeApi {
  readonly exchanges: { code: string; shopId: bigint }[] = [];
  exchangeAnswer: () => Promise<AuthorizedTokens> = () =>
    Promise.resolve({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      expiresIn: 14400,
      shopIds: [55n],
    });

  readonly refreshes: { refreshToken: string; shopId: bigint }[] = [];
  refreshAnswer: () => Promise<TokenPair> = () => {
    const n = this.refreshes.length;
    return Promise.resolve({
      accessToken: `access-${n}`,
      refreshToken: `refresh-${n}`,
      expiresIn: 14400,
    });
  };

  refresh(refreshToken: string, shopId: bigint) {
    this.refreshes.push({ refreshToken, shopId });
    return this.refreshAnswer();
  }

  readonly shopCalls: { accessToken: string; path: string }[] = [];
  shopAnswer: () => Promise<Record<string, unknown>> = () =>
    Promise.resolve({ ok: true });

  request(shop: ShopAccess, request: ShopRequest) {
    this.shopCalls.push({ accessToken: shop.accessToken, path: request.path });
    return this.shopAnswer();
  }

  authorizationUrl(redirect: string) {
    return `https://shopee.test/auth?redirect=${encodeURIComponent(redirect)}`;
  }

  exchangeCode(code: string, shopId: bigint) {
    this.exchanges.push({ code, shopId });
    return this.exchangeAnswer();
  }
}

export const fakeState: ConnectionState = {
  issue: (userId) => Promise.resolve(`state-of-${userId}`),
  belongsTo: (state, userId) => Promise.resolve(state === `state-of-${userId}`),
};
