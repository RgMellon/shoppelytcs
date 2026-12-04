import { ShopeeRequestFailedError } from '../../../../common/errors/shopee.errors';
import { ShopeeAdApi } from './shopee.ad-api';

function api(...errors: (string | undefined)[]) {
  const pauses: number[] = [];
  let calls = 0;
  const source = new ShopeeAdApi(
    {
      session: () =>
        Promise.resolve({
          shopId: 55n,
          request: () => {
            if (calls < errors.length) {
              return Promise.reject(
                new ShopeeRequestFailedError(errors[calls++]),
              );
            }
            calls += 1;
            return Promise.resolve({
              response: { campaign_list: [], has_next_page: false },
            });
          },
        }),
    },
    { wait: () => Promise.resolve() },
    (ms) => Promise.resolve(void pauses.push(ms)),
  );
  const list = async () => (await source.open('ana')).listPage(0);
  return { list, pauses, calls: () => calls };
}

describe('ShopeeAdApi', () => {
  it.each([
    undefined,
    'ads_error_rate_limit',
    'error_auth',
    'too_many_requests',
  ])('retries %s three times, waiting 1 s, 3 s and 9 s', async (error) => {
    const shopee = api(error, error, error);

    await shopee.list();

    expect(shopee.pauses).toEqual([1_000, 3_000, 9_000]);
    expect(shopee.calls()).toBe(4);
  });

  it('gives up after the third retry', async () => {
    const shopee = api(...Array<string>(4).fill('error_auth'));

    await expect(shopee.list()).rejects.toThrow(ShopeeRequestFailedError);
    expect(shopee.calls()).toBe(4);
  });

  it.each(['error_param', 'unexpected_response'])(
    'does not retry %s',
    async (error) => {
      const shopee = api(error);

      await expect(shopee.list()).rejects.toThrow(ShopeeRequestFailedError);
      expect(shopee.calls()).toBe(1);
    },
  );
});
