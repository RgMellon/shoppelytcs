import {
  FakeShopeeApi,
  InMemoryCredentials,
} from '../../../../../test/support/shopee-fakes';
import {
  ShopeeCredentialNotFoundError,
  ShopeeRefreshFailedError,
} from '../../../../common/errors/shopee.errors';
import {
  ShopeeRejectedError,
  ShopeeUnavailableError,
  type TokenPair,
} from '../../domain/shopee.api';
import { RefreshCredentialUseCase } from './refresh-credential.use-case';

const NOW = new Date('2026-12-03T12:00:00Z');

describe('RefreshCredentialUseCase', () => {
  let credentials: InMemoryCredentials;
  let api: FakeShopeeApi;
  let refresh: RefreshCredentialUseCase;
  const stored = () => credentials.rows.get('ana')!;

  beforeEach(() => {
    credentials = new InMemoryCredentials();
    api = new FakeShopeeApi();
    refresh = new RefreshCredentialUseCase(credentials, api, () => NOW);
    credentials.rows.set('ana', {
      userId: 'ana',
      shopId: 55n,
      accessToken: 'access-0',
      refreshToken: 'refresh-0',
      expiresAt: NOW,
      refreshFailedAt: null,
    });
  });

  /** A Shopee answer that waits until the test releases it. */
  const hold = () => {
    let release!: (pair: TokenPair) => void;
    api.refreshAnswer = () => new Promise((resolve) => (release = resolve));
    return () =>
      release({ accessToken: 'a-new', refreshToken: 'r-new', expiresIn: 10 });
  };
  const settle = () => new Promise((resolve) => setImmediate(resolve));

  it('saves the new pair and expiry and clears the mark', async () => {
    stored().refreshFailedAt = NOW;

    await expect(refresh.execute('ana')).resolves.toEqual({
      connected: true,
      needsReconnect: false,
      shopId: 55n,
      expiresAt: new Date('2026-12-03T16:00:00Z'),
    });
    expect(api.refreshes).toEqual([{ refreshToken: 'refresh-0', shopId: 55n }]);
    expect(stored()).toMatchObject({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
    });
  });

  it('refuses a user without a shop', async () => {
    await expect(refresh.execute('bia')).rejects.toThrow(
      ShopeeCredentialNotFoundError,
    );
  });

  it('marks the shop when Shopee rejects, keeping the tokens', async () => {
    api.refreshAnswer = () => Promise.reject(new ShopeeRejectedError('x'));

    await expect(refresh.execute('ana')).rejects.toThrow(
      ShopeeRefreshFailedError,
    );
    expect(stored()).toMatchObject({
      refreshToken: 'refresh-0',
      refreshFailedAt: NOW,
    });
  });

  it('does not mark the shop when Shopee gives no answer', async () => {
    api.refreshAnswer = () => Promise.reject(new ShopeeUnavailableError('x'));

    await expect(refresh.execute('ana')).rejects.toThrow(
      ShopeeRefreshFailedError,
    );
    expect(stored().refreshFailedAt).toBeNull();
  });

  it('records a silent try on a shop already marked', async () => {
    stored().refreshFailedAt = new Date(0);
    api.refreshAnswer = () => Promise.reject(new ShopeeUnavailableError('x'));

    await expect(refresh.execute('ana')).rejects.toThrow();
    expect(stored().refreshFailedAt).toEqual(NOW);
  });

  it('calls Shopee once for two simultaneous requests', async () => {
    const release = hold();
    const both = Promise.all([refresh.execute('ana'), refresh.execute('ana')]);
    await settle();
    release();

    const [first, second] = await both;
    expect(second).toEqual(first);
    expect(api.refreshes).toHaveLength(1);
  });

  it('does not resend a token the first of two requests saw rejected', async () => {
    api.refreshAnswer = () => Promise.reject(new ShopeeRejectedError('x'));

    const results = await Promise.allSettled([
      refresh.execute('ana'),
      refresh.execute('ana'),
    ]);

    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected']);
    expect(api.refreshes).toHaveLength(1);
  });

  it('sends nothing after waiting too long to still save the answer', async () => {
    let clock = NOW.getTime();
    refresh = new RefreshCredentialUseCase(
      credentials,
      api,
      () => new Date(clock),
    );
    api.refreshAnswer = () => {
      clock += 16_000;
      return Promise.reject(new ShopeeUnavailableError('x'));
    };

    const results = await Promise.allSettled([
      refresh.execute('ana'),
      refresh.execute('ana'),
    ]);

    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected']);
    expect(api.refreshes).toHaveLength(1);
  });

  it('asks to reconnect, without calling Shopee, when the tokens cannot be read', async () => {
    Object.assign(stored(), {
      accessToken: '',
      refreshToken: '',
      tokensUnreadable: true,
    });

    await expect(refresh.execute('ana')).rejects.toThrow(
      ShopeeRefreshFailedError,
    );
    expect(api.refreshes).toHaveLength(0);
    expect(stored().refreshFailedAt).toBeNull();
  });

  it('waits for a running refresh on shutdown and starts no other', async () => {
    const release = hold();
    const running = refresh.execute('ana');
    await settle();
    let stopped = false;
    const shutdown = refresh.shutdown().then(() => (stopped = true));

    await expect(refresh.execute('ana')).rejects.toThrow(
      ShopeeRefreshFailedError,
    );
    await settle();
    expect(stopped).toBe(false);
    release();
    await shutdown;
    await running;
    expect(stored().refreshToken).toBe('r-new');
    expect(api.refreshes).toHaveLength(1);
  });
});
