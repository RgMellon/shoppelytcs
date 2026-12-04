import {
  FakeShopeeApi,
  InMemoryCredentials,
} from '../../../../../test/support/shopee-fakes';
import {
  ShopeeReconnectRequiredError,
  ShopeeRefreshFailedError,
  ShopeeRequestFailedError,
} from '../../../../common/errors/shopee.errors';
import {
  ShopeeRejectedError,
  ShopeeUnavailableError,
} from '../../domain/shopee.api';
import { ShopeeShopGateway } from '../shopee-shop.gateway';
import { RefreshCredentialUseCase } from './refresh-credential.use-case';
import { RefreshDueCredentialsUseCase } from './refresh-due-credentials.use-case';

const NOW = new Date('2026-12-03T12:00:00Z');
const minutes = (n: number) => new Date(NOW.getTime() + n * 60_000);
const days = (n: number) => minutes(n * 24 * 60);

describe('automatic refresh', () => {
  let credentials: InMemoryCredentials;
  let api: FakeShopeeApi;
  let refresh: RefreshCredentialUseCase;
  let failures: string[];
  let round: RefreshDueCredentialsUseCase;

  const add = (
    userId: string,
    expiresAt: Date,
    refreshFailedAt: Date | null = null,
  ) =>
    credentials.rows.set(userId, {
      userId,
      shopId: 55n,
      accessToken: 'access-0',
      refreshToken: `token-of-${userId}`,
      expiresAt,
      refreshFailedAt,
    });
  const refreshed = () => api.refreshes.map((r) => r.refreshToken);

  beforeEach(() => {
    credentials = new InMemoryCredentials();
    api = new FakeShopeeApi();
    refresh = new RefreshCredentialUseCase(credentials, api, () => NOW);
    failures = [];
    round = new RefreshDueCredentialsUseCase(
      credentials,
      refresh,
      (userId) => failures.push(userId),
      () => NOW,
    );
  });

  it.each([
    ['expiring in 29 minutes', minutes(29), null, true],
    ['expiring in 30 minutes', minutes(30), null, false],
    ['expiring in 31 minutes', minutes(31), null, false],
    ['expired 2 days ago', days(-2), null, true],
    ['marked 59 minutes ago', days(-2), minutes(-59), false],
    ['marked 60 minutes ago', days(-2), minutes(-60), true],
    ['marked, expired 30 days ago', days(-30), minutes(-90), true],
    ['marked, expired 31 days ago', days(-31), minutes(-90), false],
  ])('handles a credential %s', async (_, expiresAt, failedAt, expected) => {
    add('ana', expiresAt, failedAt);

    await round.execute();

    expect(refreshed()).toEqual(expected ? ['token-of-ana'] : []);
  });

  it.each([
    [new ShopeeRejectedError('x'), NOW],
    [new ShopeeUnavailableError('x'), null],
  ])('goes on to the next after %s', async (failure, mark) => {
    add('ana', minutes(1));
    add('bia', minutes(2));
    api.refreshAnswer = () => Promise.reject(failure);

    await round.execute();

    expect(failures).toEqual(['ana', 'bia']);
    expect(credentials.rows.get('ana')!.refreshFailedAt).toEqual(mark);
  });

  it('refreshes once when two instances run the same round', async () => {
    add('ana', minutes(1));
    const other = new RefreshDueCredentialsUseCase(
      credentials,
      new RefreshCredentialUseCase(credentials, api, () => NOW),
      () => undefined,
      () => NOW,
    );

    await Promise.all([round.execute(), other.execute()]);

    expect(refreshed()).toEqual(['token-of-ana']);
  });

  it('starts nothing after shutdown', async () => {
    add('ana', minutes(1));
    await refresh.shutdown();

    await round.execute();

    expect(refreshed()).toEqual([]);
  });

  describe('shop gateway', () => {
    let gateway: ShopeeShopGateway;
    const call = () =>
      gateway.request('ana', { method: 'GET', path: '/api/v2/x' });
    const invalid = () =>
      Promise.reject(new ShopeeRejectedError('invalid_acceess_token'));

    beforeEach(() => {
      gateway = new ShopeeShopGateway(credentials, api, refresh, () => NOW);
      add('ana', minutes(100));
    });

    it('refreshes once and repeats with the new token', async () => {
      api.shopAnswer = () =>
        api.shopCalls.length === 1 ? invalid() : Promise.resolve({ ok: 1 });

      await expect(call()).resolves.toEqual({ ok: 1 });
      expect(api.shopCalls.map((c) => c.accessToken)).toEqual([
        'access-0',
        'access-1',
      ]);
      expect(api.refreshes).toHaveLength(1);
    });

    it('gives up when the repeat fails too', async () => {
      api.shopAnswer = invalid;

      await expect(call()).rejects.toThrow(ShopeeRequestFailedError);
      expect(api.shopCalls).toHaveLength(2);
      expect(api.refreshes).toHaveLength(1);
    });

    it('does not refresh on another error', async () => {
      api.shopAnswer = () =>
        Promise.reject(new ShopeeRejectedError('error_auth'));

      await expect(call()).rejects.toMatchObject({ shopeeError: 'error_auth' });
      expect(api.refreshes).toHaveLength(0);
    });

    it('reports a failed refresh without repeating', async () => {
      api.shopAnswer = invalid;
      api.refreshAnswer = () => Promise.reject(new ShopeeRejectedError('x'));

      await expect(call()).rejects.toThrow(ShopeeRefreshFailedError);
      expect(api.shopCalls).toHaveLength(1);
    });

    it('does not call for a shop that must reconnect', async () => {
      add('ana', minutes(-1), minutes(-5));

      await expect(call()).rejects.toThrow(ShopeeReconnectRequiredError);
      expect(api.shopCalls).toHaveLength(0);
    });
  });
});
