import {
  FakeShopeeApi,
  fakeState,
  InMemoryCredentials,
} from '../../../../../test/support/shopee-fakes';
import {
  DifferentShopNotSupportedError,
  InvalidCallbackError,
  InvalidStateError,
  MainAccountNotSupportedError,
  ShopeeRequestFailedError,
  ShopIdMismatchError,
} from '../../../../common/errors/shopee.errors';
import {
  ShopeeRejectedError,
  ShopeeUnavailableError,
} from '../../domain/shopee.api';
import { ConnectShopUseCase } from './connect-shop.use-case';
import { GetAuthorizationUrlUseCase } from './get-authorization-url.use-case';
import { GetConnectionStatusUseCase } from './get-connection-status.use-case';

const NOW = new Date('2026-12-03T12:00:00Z');
const callback = (userId: string, shopId = '55') => ({
  userId,
  code: 'the-code',
  shopId,
  state: `state-of-${userId}`,
});

describe('shop connection', () => {
  let credentials: InMemoryCredentials;
  let api: FakeShopeeApi;
  let connect: ConnectShopUseCase;
  let status: GetConnectionStatusUseCase;

  beforeEach(() => {
    credentials = new InMemoryCredentials();
    api = new FakeShopeeApi();
    connect = new ConnectShopUseCase(credentials, api, fakeState, () => NOW);
    status = new GetConnectionStatusUseCase(credentials);
  });

  it('puts the state of the user inside the redirect', async () => {
    const url = await new GetAuthorizationUrlUseCase(
      api,
      fakeState,
      'http://client.test/callback',
    ).execute('ana');

    expect(new URL(url).searchParams.get('redirect')).toBe(
      'http://client.test/callback?state=state-of-ana',
    );
  });

  it('saves the exchanged tokens and the expiry', async () => {
    await expect(connect.execute(callback('ana'))).resolves.toEqual({
      connected: true,
      needsReconnect: false,
      shopId: 55n,
      expiresAt: new Date('2026-12-03T16:00:00Z'),
    });
    expect(credentials.rows.get('ana')).toMatchObject({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
    });
  });

  it.each([
    ['no code', { code: undefined }],
    ['no shop_id', { shopId: undefined }],
    ['no state', { state: undefined }],
    ['shop_id zero', { shopId: '0' }],
    ['a negative shop_id', { shopId: '-5' }],
    ['a fractional shop_id', { shopId: '5.5' }],
    ['a huge shop_id', { shopId: '9'.repeat(20) }],
  ])('refuses %s without calling Shopee', async (_, patch) => {
    await expect(
      connect.execute({ ...callback('ana'), ...patch }),
    ).rejects.toThrow(InvalidCallbackError);
    expect(api.exchanges).toHaveLength(0);
  });

  it('refuses a main account', async () => {
    await expect(
      connect.execute({
        ...callback('ana'),
        shopId: undefined,
        mainAccountId: '9',
      }),
    ).rejects.toThrow(MainAccountNotSupportedError);
  });

  it('refuses the state of another user without calling Shopee', async () => {
    await expect(
      connect.execute({ ...callback('ana'), state: 'state-of-bia' }),
    ).rejects.toThrow(InvalidStateError);
    expect(api.exchanges).toHaveLength(0);
  });

  it.each([[[55n]], [[]]])(
    'saves and removes nothing when shop_id 1 is not in %p',
    async (shopIds) => {
      await connect.execute(callback('bia'));
      api.exchangeAnswer = () =>
        Promise.resolve({
          accessToken: 'a',
          refreshToken: 'r',
          expiresIn: 1,
          shopIds,
        });

      await expect(connect.execute(callback('ana', '1'))).rejects.toThrow(
        ShopIdMismatchError,
      );
      expect([...credentials.rows.keys()]).toEqual(['bia']);
    },
  );

  it('moves the shop to whoever proves the authorization', async () => {
    await connect.execute(callback('bia'));
    await connect.execute(callback('ana'));

    expect([...credentials.rows.keys()]).toEqual(['ana']);
  });

  it.each([
    new ShopeeRejectedError('invalid_code'),
    new ShopeeUnavailableError('timeout'),
  ])('keeps the other credential when Shopee fails: %s', async (failure) => {
    await connect.execute(callback('bia'));
    api.exchangeAnswer = () => Promise.reject(failure);

    await expect(connect.execute(callback('ana'))).rejects.toThrow(
      ShopeeRequestFailedError,
    );
    expect([...credentials.rows.keys()]).toEqual(['bia']);
  });

  it('refuses to switch to another shop without calling Shopee', async () => {
    await connect.execute(callback('ana'));

    await expect(connect.execute(callback('ana', '77'))).rejects.toThrow(
      DifferentShopNotSupportedError,
    );
    expect(api.exchanges).toHaveLength(1);
  });

  it('reconnects the same shop, clearing the failure mark', async () => {
    await connect.execute(callback('ana'));
    credentials.rows.get('ana')!.refreshFailedAt = NOW;

    await expect(connect.execute(callback('ana'))).resolves.toMatchObject({
      needsReconnect: false,
    });
  });

  it('shows each user only their own connection', async () => {
    await connect.execute(callback('bia'));

    await expect(status.execute('ana')).resolves.toEqual({
      connected: false,
      needsReconnect: false,
      shopId: null,
      expiresAt: null,
    });
  });
});
