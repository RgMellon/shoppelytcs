import { createHmac } from 'node:crypto';
import { ShopeeHttpApi } from './shopee.http-api';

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
