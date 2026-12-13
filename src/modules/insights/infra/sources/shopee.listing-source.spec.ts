import { ShopeeRequestFailedError } from '../../../../common/errors/shopee.errors';
import type { ShopRequest } from '../../../shopee.connection/domain/shopee.api';
import { ShopeeListingSource } from './shopee.listing-source';

type Answer = (request: ShopRequest) => Record<string, unknown>;

function source(answers: Record<string, Answer>) {
  const sent: ShopRequest[] = [];
  const order: string[] = [];
  const gateway = {
    session: (_userId: string, beforeCall?: () => Promise<void>) =>
      Promise.resolve({
        shopId: 55n,
        request: async (request: ShopRequest) => {
          await beforeCall?.();
          sent.push(request);
          order.push(`call ${request.path}`);
          const endpoint = request.path.split('/').slice(-2).join('/');
          return answers[endpoint](request);
        },
      }),
  };
  const pacer = {
    wait: () => {
      order.push('wait');
      return Promise.resolve();
    },
  };
  const listings = new ShopeeListingSource(gateway, pacer, () =>
    Promise.resolve(),
  );
  return { listings, sent, order };
}

const fail = (code: string) => () => {
  throw new ShopeeRequestFailedError(code);
};

const item = {
  'product/get_item_violation_info': () => ({
    response: {
      item_list: [
        {
          item_id: 100,
          item_name: 'Saboneteira',
          item_status: 'NORMAL',
          deboost: false,
        },
      ],
    },
  }),
};

const metrics = {
  'account_health/get_shop_performance': () => ({
    response: {
      metric_list: [
        {
          metric_name: 'late_shipment_rate',
          current_period: 6,
          target: { value: 5, comparator: '<' },
        },
      ],
    },
  }),
};

describe('ShopeeListingSource', () => {
  it('only reads, through the session, waiting for the pacer before each call', async () => {
    const { listings, sent, order } = source({ ...item, ...metrics });

    const listing = await listings.read('u1', '100');

    expect(listing).toEqual({
      name: 'Saboneteira',
      violation: expect.objectContaining({ item_status: 'NORMAL' }) as object,
      shopMetrics: [
        {
          name: 'late_shipment_rate',
          current: 6,
          target: { value: 5, comparator: '<' },
        },
      ],
    });
    expect(sent.map((request) => request.method)).toEqual(['GET', 'GET']);
    expect(sent[0].query).toEqual({ item_id_list: '100' });
    expect(order).toEqual([
      'wait',
      'call /api/v2/product/get_item_violation_info',
      'wait',
      'call /api/v2/account_health/get_shop_performance',
    ]);
  });

  it('answers null when Shopee says the item is not of this shop', async () => {
    const { listings, sent } = source({
      'product/get_item_violation_info': fail('error_param'),
    });

    await expect(listings.read('u1', '1')).resolves.toBeNull();
    expect(sent).toHaveLength(1);
  });

  it('answers null when Shopee returns no item', async () => {
    const { listings } = source({
      'product/get_item_violation_info': () => ({
        response: { item_list: [] },
      }),
    });

    await expect(listings.read('u1', '1')).resolves.toBeNull();
  });

  it('fails when the item status cannot be read', async () => {
    const { listings } = source({
      'product/get_item_violation_info': fail('error_server'),
    });

    await expect(listings.read('u1', '100')).rejects.toThrow(
      ShopeeRequestFailedError,
    );
  });

  it('tries the shop health once and leaves it unread when it fails', async () => {
    const { listings, sent } = source({
      ...item,
      'account_health/get_shop_performance': fail('error_server'),
    });

    const listing = await listings.read('u1', '100');

    expect(listing?.shopMetrics).toBeNull();
    expect(
      sent.filter((request) => request.path.endsWith('get_shop_performance')),
    ).toHaveLength(1);
  });
});
