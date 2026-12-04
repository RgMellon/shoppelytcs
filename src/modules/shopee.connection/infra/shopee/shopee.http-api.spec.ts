import { createHmac } from 'node:crypto';
import { ShopeeHttpApi } from './shopee.http-api';

describe('ShopeeHttpApi shop calls', () => {
  afterEach(() => jest.restoreAllMocks());

  it('signs with the access token and the shop', async () => {
    const fetch = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response('{"error":""}'));
    const api = new ShopeeHttpApi(
      { baseUrl: 'https://s.test', partnerId: '1000', partnerKey: 'k' },
      () => new Date(1_700_000_000_000),
    );

    await api.request(
      { accessToken: 'tok', shopId: 55n },
      { method: 'GET', path: '/api/v2/shop/get_shop_info' },
    );

    const url = fetch.mock.calls[0][0] as URL;
    expect(Object.fromEntries(url.searchParams)).toEqual({
      partner_id: '1000',
      timestamp: '1700000000',
      access_token: 'tok',
      shop_id: '55',
      sign: createHmac('sha256', 'k')
        .update('1000/api/v2/shop/get_shop_info1700000000tok55')
        .digest('hex'),
    });
  });
});

describe('ShopeeHttpApi', () => {
  it('builds a signed authorization URL', () => {
    const api = new ShopeeHttpApi(
      {
        baseUrl: 'https://partner.shopee.test',
        partnerId: '1000',
        partnerKey: 'test-partner-key',
      },
      () => new Date(1_700_000_000_999),
    );

    const url = new URL(api.authorizationUrl('http://c.test/cb?state=abc'));

    expect(url.origin + url.pathname).toBe(
      'https://partner.shopee.test/api/v2/shop/auth_partner',
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      partner_id: '1000',
      timestamp: '1700000000',
      sign: createHmac('sha256', 'test-partner-key')
        .update('1000/api/v2/shop/auth_partner1700000000')
        .digest('hex'),
      redirect: 'http://c.test/cb?state=abc',
    });
    expect(url.toString()).not.toContain('test-partner-key');
  });
});
