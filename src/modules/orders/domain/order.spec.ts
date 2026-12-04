import {
  assembleOrder,
  replaces,
  type DraftItem,
  type DraftOrder,
} from './order';

const item: DraftItem = {
  itemId: '100',
  modelId: '11',
  itemName: 'Vaso',
  modelName: 'Preto',
  quantity: 2,
  discountedPrice: 29.9,
  originalPrice: 39.9,
  promotionType: null,
  promotionGroupId: null,
};

const draft: DraftOrder = {
  orderSn: 'A1',
  status: 'SHIPPED',
  totalAmount: null,
  buyerPaidAmount: null,
  payTime: null,
  createTime: new Date('2026-11-01T10:00:00Z'),
  updateTime: new Date('2026-11-02T10:00:00Z'),
  items: [item],
};

describe('assembleOrder', () => {
  it('keeps amounts and payment time null when Shopee omits them', () => {
    expect(assembleOrder(draft)).toMatchObject({
      totalAmount: null,
      buyerPaidAmount: null,
      payTime: null,
    });
  });

  it('stores model 0 when the item comes without a model id', () => {
    const order = assembleOrder({
      ...draft,
      items: [{ ...item, modelId: undefined }],
    });
    expect(order?.items[0].modelId).toBe('0');
  });

  it('accepts a price of zero', () => {
    const order = assembleOrder({
      ...draft,
      items: [{ ...item, discountedPrice: 0 }],
    });
    expect(order?.items[0].discountedPrice).toBe(0);
  });

  it.each<[string, Partial<DraftOrder>]>([
    ['no status', { status: null }],
    ['no creation time', { createTime: null }],
    ['no update time', { updateTime: null }],
    ['no item list', { items: null }],
    ['an empty item list', { items: [] }],
  ])('rejects an order with %s', (_, change) => {
    expect(assembleOrder({ ...draft, ...change })).toBeNull();
  });

  it.each<[string, Partial<DraftItem>]>([
    ['no item id', { itemId: null }],
    ['an unreadable model id', { modelId: null }],
    ['no quantity', { quantity: null }],
    ['quantity zero', { quantity: 0 }],
    ['a fractional quantity', { quantity: 1.5 }],
    ['no price', { discountedPrice: null }],
    ['a negative price', { discountedPrice: -1 }],
  ])('rejects the whole order when an item has %s', (_, change) => {
    const items = [item, { ...item, ...change }];
    expect(assembleOrder({ ...draft, items })).toBeNull();
  });
});

describe('replaces', () => {
  const order = assembleOrder(draft)!;

  it.each([
    [null, true],
    [new Date('2026-11-01T10:00:00Z'), true],
    [order.updateTime, true],
    [new Date('2026-11-02T10:00:01Z'), false],
  ])('against a stored update time of %p answers %p', (stored, expected) => {
    expect(replaces(stored, order)).toBe(expected);
  });
});
