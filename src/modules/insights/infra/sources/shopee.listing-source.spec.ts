import { ShopeeRequestFailedError } from '../../../../common/errors/shopee.errors';
import type { ShopRequest } from '../../../shopee.connection/domain/shopee.api';
import { ShopeeListingSource } from './shopee.listing-source';

type Answer = (request: ShopRequest) => Record<string, unknown>;

const answers: Record<string, Answer> = {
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
  'product/get_item_base_info': () => ({
    response: {
      item_list: [
        {
          item_id: 100,
          item_name: 'Saboneteira Porta Sabonete',
          description: 'Saboneteira de inox',
          category_id: 101143,
          attribute_list: [
            {
              attribute_id: 7,
              attribute_value_list: [
                { value_id: 0, original_value_name: '15', value_unit: 'cm' },
              ],
              is_mandatory: false,
            },
            { attribute_id: 8, attribute_value_list: [], is_mandatory: true },
          ],
          image: { image_url_list: ['a.jpg', 'b.jpg'], image_ratio: '3:4' },
          video_info: [{ video_url: 'v.mp4' }],
        },
      ],
    },
  }),
  'product/get_attribute_tree': () => ({
    response: {
      list: [
        {
          attribute_tree: [
            {
              attribute_id: 8,
              mandatory: true,
              name: 'Contains Bluetooth',
              multi_lang: [{ language: 'pt-BR', value: 'Contém Bluetooth' }],
            },
            { attribute_id: 7, mandatory: false, name: 'Size' },
          ],
        },
      ],
    },
  }),
  'product/get_item_extra_info': () => ({
    response: {
      item_list: [
        { item_id: 100, rating_star: 4.7, comment_count: 2, views: 31 },
      ],
    },
  }),
  'product/get_comment': () => ({
    response: {
      item_comment_list: [
        {
          comment: 'bom',
          rating_star: 4,
          create_time: 1_700_000_000,
          buyer_username: 'comprador1',
        },
        {
          comment: 'ótimo',
          rating_star: 5,
          create_time: 1_700_100_000,
          buyer_username: 'comprador2',
        },
      ],
      more: false,
    },
  }),
  'ads/get_recommended_keyword_list': () => ({
    response: {
      suggested_keyword_list: [
        {
          keyword: 'saboneteira',
          quality_score: 10,
          search_volume: 500,
          suggested_bid: 1.2,
        },
      ],
    },
  }),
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

function source(overrides: Record<string, Answer> = {}) {
  const sent: ShopRequest[] = [];
  let waits = 0;
  const all = { ...answers, ...overrides };
  const gateway = {
    session: (_userId: string, beforeCall?: () => Promise<void>) =>
      Promise.resolve({
        shopId: 55n,
        request: async (request: ShopRequest) => {
          await beforeCall?.();
          sent.push(request);
          return all[request.path.split('/').slice(-2).join('/')](request);
        },
      }),
  };
  const pacer = {
    wait: () => {
      waits += 1;
      return Promise.resolve();
    },
  };
  const listings = new ShopeeListingSource(gateway, pacer, () =>
    Promise.resolve(),
  );
  return { listings, sent, waits: () => waits };
}

const fail = (code: string) => () => {
  throw new ShopeeRequestFailedError(code);
};

const calls = (sent: ShopRequest[], endpoint: string) =>
  sent.filter((request) => request.path.endsWith(endpoint)).length;

describe('ShopeeListingSource', () => {
  it('reads the listing through the session with GET only, waiting for the pacer before each call', async () => {
    const { listings, sent, waits } = source();

    const listing = await listings.read('u1', '100');

    expect(listing).toEqual({
      name: 'Saboneteira Porta Sabonete',
      description: 'Saboneteira de inox',
      violation: expect.objectContaining({ item_status: 'NORMAL' }) as object,
      images: ['a.jpg', 'b.jpg'],
      imageRatio: '3:4',
      videos: 1,
      attributes: [{ id: 7, values: ['15 cm'] }],
      filledAttributes: [7],
      categoryAttributes: [
        { id: 8, name: 'Contém Bluetooth', mandatory: true },
        { id: 7, name: 'Size', mandatory: false },
      ],
      extra: { rating: 4.7, comments: 2, views: 31 },
      reviews: [
        { rating: 5, text: 'ótimo', date: '2023-11-16T02:00:00.000Z' },
        { rating: 4, text: 'bom', date: '2023-11-14T22:13:20.000Z' },
      ],
      keywords: [
        { keyword: 'saboneteira', qualityScore: 10, searchVolume: 500 },
      ],
      shopMetrics: [
        {
          name: 'late_shipment_rate',
          current: 6,
          target: { value: 5, comparator: '<' },
        },
      ],
    });
    expect(sent).toHaveLength(7);
    expect(sent.every((request) => request.method === 'GET')).toBe(true);
    expect(waits()).toBe(7);
    expect(
      sent.find((request) => request.path.endsWith('get_attribute_tree'))
        ?.query,
    ).toEqual({ category_id_list: '101143', language: 'pt-br' });
  });

  it('never lets the buyer name out', async () => {
    const { listings } = source();

    const listing = await listings.read('u1', '100');

    expect(JSON.stringify(listing)).not.toContain('comprador');
  });

  it('answers null when Shopee says the item is not of this shop, without retrying', async () => {
    const { listings, sent } = source({
      'product/get_item_violation_info': fail('error_param'),
    });

    await expect(listings.read('u1', '1')).resolves.toBeNull();
    expect(sent).toHaveLength(1);
  });

  it('answers null when Shopee returns no item', async () => {
    const { listings } = source({
      'product/get_item_base_info': () => ({ response: {} }),
    });

    await expect(listings.read('u1', '1')).resolves.toBeNull();
  });

  it.each(['product/get_item_violation_info', 'product/get_item_base_info'])(
    'fails when %s cannot be read, after retrying',
    async (endpoint) => {
      const { listings, sent } = source({ [endpoint]: fail('error_server') });

      await expect(listings.read('u1', '100')).rejects.toThrow(
        ShopeeRequestFailedError,
      );
      expect(calls(sent, endpoint)).toBe(3);
    },
  );

  it.each([
    ['product/get_attribute_tree', 'categoryAttributes'],
    ['product/get_item_extra_info', 'extra'],
    ['product/get_comment', 'reviews'],
    ['ads/get_recommended_keyword_list', 'keywords'],
    ['account_health/get_shop_performance', 'shopMetrics'],
  ])(
    'tries %s once and leaves %s unread when it fails',
    async (endpoint, field) => {
      const { listings, sent } = source({ [endpoint]: fail('error_server') });

      const listing = await listings.read('u1', '100');

      expect(listing).toMatchObject({ [field]: null, videos: 1 });
      expect(calls(sent, endpoint)).toBe(1);
    },
  );
});
