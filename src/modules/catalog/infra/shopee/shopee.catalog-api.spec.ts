import {
  ShopeeReconnectRequiredError,
  ShopeeRequestFailedError,
} from '../../../../common/errors/shopee.errors';
import type { ShopRequest } from '../../../shopee.connection/domain/shopee.api';
import { ShopeeCatalogApi } from './shopee.catalog-api';

function setup(answer: (request: ShopRequest) => object) {
  const requests: ShopRequest[] = [];
  const pauses: number[] = [];
  let paced = 0;
  const api = new ShopeeCatalogApi(
    {
      session: (_: string, beforeCall?: () => Promise<void>) =>
        Promise.resolve({
          shopId: 55n,
          request: async (request: ShopRequest) => {
            await beforeCall?.();
            requests.push(request);
            return { response: answer(request) };
          },
        }),
    },
    { wait: () => Promise.resolve(void (paced += 1)) },
    (ms) => Promise.resolve(void pauses.push(ms)),
  );
  return {
    open: () => api.open('user'),
    requests,
    pauses,
    paced: () => paced,
  };
}

const priced = {
  price_info: [{ current_price: 10, original_price: 12 }],
  stock_info_v2: {
    summary_info: { total_available_stock: 3, total_reserved_stock: 2 },
  },
};

describe('ShopeeCatalogApi', () => {
  it('lists active ids page by page, once each', async () => {
    const shop = setup(({ query }) => {
      const offset = Number(query!.offset);
      const size = offset === 200 ? 50 : 100;
      return {
        item: Array.from({ length: size }, (_, i) => ({
          item_id: offset + i || 100,
        })),
        total_count: 250,
        has_next_page: offset < 200,
      };
    });
    const ids = await (await shop.open()).listActiveItemIds();
    expect(shop.requests.map((r) => r.query)).toEqual(
      ['0', '100', '200'].map((offset) => ({
        offset,
        page_size: '100',
        item_status: 'NORMAL',
      })),
    );
    expect(ids).toHaveLength(249);
    expect(shop.paced()).toBe(3);
    expect(shop.requests.every((r) => r.method === 'GET')).toBe(true);
  });

  it('accepts a shop that announces no products', async () => {
    const shop = setup(() => ({ total_count: 0, has_next_page: false }));
    await expect((await shop.open()).listActiveItemIds()).resolves.toEqual([]);
  });

  it.each([
    ['no response', undefined],
    ['no has_next_page', { item: [] }],
    [
      'products announced but no list',
      { total_count: 3, has_next_page: false },
    ],
    [
      'an empty list that announces products',
      { item: [], total_count: 2, has_next_page: false },
    ],
    ['another page but no item', { item: [], has_next_page: true }],
  ])('rejects a listing page with %s', async (_, page) => {
    const shop = setup(() => page as object);
    await expect((await shop.open()).listActiveItemIds()).rejects.toThrow(
      ShopeeRequestFailedError,
    );
    expect(shop.requests).toHaveLength(1);
  });

  it('reads variants and leaves unreadable ones empty', async () => {
    const shop = setup(() => ({
      model: [
        { model_id: 11, model_name: 'Preto', ...priced },
        { model_id: 12, model_name: '', price_info: [] },
        { model_id: 13, price_info: priced.price_info },
      ],
    }));
    const { variants } = await (await shop.open()).variants('100');
    expect(variants).toEqual([
      {
        modelId: '11',
        name: 'Preto',
        price: 10,
        originalPrice: 12,
        stockAvailable: 3,
        stockReserved: 2,
        tierIndex: [],
      },
      null,
      null,
    ]);
  });

  it('reads the options with their photo and which ones each variant uses', async () => {
    const shop = setup(() => ({
      tier_variation: [
        {
          name: 'Cor',
          option_list: [
            { option: 'Azul', image: { image_url: 'https://img/azul' } },
            { option: 'Preto' },
          ],
        },
        { name: 'Tamanho', option_list: [{ option: 'P' }] },
      ],
      model: [
        { model_id: 11, model_name: 'Azul,P', tier_index: [0, 0], ...priced },
      ],
    }));
    const listed = await (await shop.open()).variants('100');
    expect(listed.options).toEqual([
      { tier: 0, position: 0, name: 'Azul', imageUrl: 'https://img/azul' },
      { tier: 0, position: 1, name: 'Preto', imageUrl: null },
      { tier: 1, position: 0, name: 'P', imageUrl: null },
    ]);
    expect(listed.variants[0]).toMatchObject({ tierIndex: [0, 0] });
  });

  it('reads the product photos, and none when the item has none', async () => {
    const shop = setup(() => ({
      item_list: [
        {
          item_id: 1,
          item_name: 'A',
          item_status: 'NORMAL',
          has_model: true,
          image: { image_url_list: ['https://img/1', 'https://img/2'] },
        },
        { item_id: 2, item_name: 'B', item_status: 'NORMAL', has_model: true },
      ],
    }));
    const details = await (await shop.open()).details(['1', '2']);
    expect(details.get('1')!.images).toEqual([
      'https://img/1',
      'https://img/2',
    ]);
    expect(details.get('2')!.images).toEqual([]);
  });

  it('reads details, with the product price and stock as a fallback', async () => {
    const shop = setup(() => ({
      item_list: [
        {
          item_id: 1,
          item_name: 'A',
          item_status: 'NORMAL',
          has_model: false,
          ...priced,
        },
        { item_id: 2, item_status: 'NORMAL', has_model: true },
      ],
    }));
    const details = await (await shop.open()).details(['1', '2']);
    expect(shop.requests[0].query).toEqual({ item_id_list: '1,2' });
    expect(details.get('1')).toMatchObject({
      hasModel: false,
      ownVariant: { modelId: '0', price: 10, stockAvailable: 3 },
    });
    expect(details.get('2')).toBeNull();
  });

  it('retries a failed call after 1s and 3s', async () => {
    let tries = 0;
    const shop = setup(() => {
      if (++tries < 3) throw new ShopeeRequestFailedError('error_server');
      return { model: [] };
    });
    await expect((await shop.open()).variants('1')).resolves.toEqual({
      variants: [],
      options: [],
    });
    expect(shop.pauses).toEqual([1_000, 3_000]);
  });

  it('gives up after two retries', async () => {
    const shop = setup(() => {
      throw new ShopeeRequestFailedError();
    });
    await expect((await shop.open()).variants('1')).rejects.toThrow(
      ShopeeRequestFailedError,
    );
    expect(shop.requests).toHaveLength(3);
  });

  it('does not retry an unusable connection', async () => {
    const shop = setup(() => {
      throw new ShopeeReconnectRequiredError();
    });
    await expect((await shop.open()).variants('1')).rejects.toThrow(
      ShopeeReconnectRequiredError,
    );
    expect(shop.requests).toHaveLength(1);
  });
});
