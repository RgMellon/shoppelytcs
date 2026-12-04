import { InMemoryCredentials } from '../../../../../test/support/shopee-fakes';
import {
  ShopeeNotConnectedError,
  ShopeeReconnectRequiredError,
} from '../../../../common/errors/shopee.errors';
import { CheckSyncAccessUseCase } from './check-sync-access.use-case';

const NOW = new Date('2026-12-03T12:00:00Z');
const minutes = (n: number) => new Date(NOW.getTime() + n * 60_000);

describe('CheckSyncAccessUseCase', () => {
  const check = (expiresAt?: Date, refreshFailedAt: Date | null = null) => {
    const credentials = new InMemoryCredentials();
    if (expiresAt) {
      credentials.rows.set('ana', {
        userId: 'ana',
        shopId: 55n,
        accessToken: 'a',
        refreshToken: 'r',
        expiresAt,
        refreshFailedAt,
      });
    }
    return new CheckSyncAccessUseCase(credentials, () => NOW).execute('ana');
  };

  it('refuses a user without a shop', async () => {
    await expect(check()).rejects.toThrow(ShopeeNotConnectedError);
  });

  it('lets an unmarked shop through even when the token expired', async () => {
    await expect(check(minutes(-60))).resolves.toBeUndefined();
  });

  it('lets a marked shop through while its token is valid', async () => {
    await expect(check(minutes(20), minutes(-1))).resolves.toBeUndefined();
  });

  it('refuses a marked shop with an expired token', async () => {
    await expect(check(minutes(0), minutes(-1))).rejects.toThrow(
      ShopeeReconnectRequiredError,
    );
  });
});
