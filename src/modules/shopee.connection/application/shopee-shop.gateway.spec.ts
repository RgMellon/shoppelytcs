import {
  FakeShopeeApi,
  InMemoryCredentials,
} from '../../../../test/support/shopee-fakes';
import { ShopeeShopChangedError } from '../../../common/errors/shopee.errors';
import {
  INVALID_ACCESS_TOKEN,
  ShopeeRejectedError,
} from '../domain/shopee.api';
import { ShopeeShopGateway } from './shopee-shop.gateway';
import { RefreshCredentialUseCase } from './use-cases/refresh-credential.use-case';

async function setup() {
  const credentials = new InMemoryCredentials();
  const api = new FakeShopeeApi();
  const credential = {
    userId: 'ana',
    shopId: 55n,
    accessToken: 'access-0',
    refreshToken: 'refresh-0',
    expiresAt: new Date(Date.now() + 3_600_000),
    refreshFailedAt: null,
  };
  await credentials.connect(credential);
  const gateway = new ShopeeShopGateway(
    credentials,
    api,
    new RefreshCredentialUseCase(credentials, api),
  );
  return { api, credentials, credential, gateway };
}

const call = { method: 'GET' as const, path: '/x' };

describe('shop session', () => {
  it('waits before every call it sends, the refresh and the repeat included', async () => {
    const { api, gateway } = await setup();
    const events: string[] = [];
    api.shopAnswer = () => {
      events.push('shop');
      return events.filter((e) => e === 'shop').length === 1
        ? Promise.reject(new ShopeeRejectedError(INVALID_ACCESS_TOKEN))
        : Promise.resolve({});
    };
    const refresh = api.refreshAnswer;
    api.refreshAnswer = () => {
      events.push('refresh');
      return refresh();
    };
    const session = await gateway.session('ana', () =>
      Promise.resolve(void events.push('wait')),
    );
    await session.request(call);
    expect(events).toEqual(['wait', 'shop', 'wait', 'refresh', 'wait', 'shop']);
  });

  it('discards an answer when the shop changed while it was on the way', async () => {
    const { api, credentials, credential, gateway } = await setup();
    const session = await gateway.session('ana');
    api.shopAnswer = async () => {
      await credentials.connect({ ...credential, shopId: 77n });
      return {};
    };
    await expect(session.request(call)).rejects.toThrow(ShopeeShopChangedError);
  });
});
