import type { Order, OrderItem } from './order';
import { periodRange, summarize } from './sales-summary';

const item: OrderItem = {
  itemId: '100',
  modelId: '11',
  itemName: 'Vaso',
  modelName: 'Preto',
  quantity: 1,
  discountedPrice: 10,
  originalPrice: null,
  promotionType: null,
  promotionGroupId: null,
};

function order(orderSn: string, items: Partial<OrderItem>[], rest = {}): Order {
  const createTime = new Date('2026-12-01T12:00:00Z');
  return {
    orderSn,
    status: 'COMPLETED',
    totalAmount: 999,
    buyerPaidAmount: null,
    payTime: null,
    createTime,
    updateTime: createTime,
    items: items.map((change) => ({ ...item, ...change })),
    ...rest,
  };
}

describe('summarize', () => {
  it.each([
    'READY_TO_SHIP',
    'PROCESSED',
    'SHIPPED',
    'TO_CONFIRM_RECEIVE',
    'COMPLETED',
  ])('counts a %s order', (status) => {
    expect(summarize([order('A', [{}], { status })]).totalOrders).toBe(1);
  });

  it.each([
    'CANCELLED',
    'IN_CANCEL',
    'UNPAID',
    'INVOICE_PENDING',
    'TO_RETURN',
    'RETRY_SHIP',
    'SOMETHING_NEW',
  ])('leaves a %s order out', (status) => {
    expect(summarize([order('A', [{}], { status })])).toMatchObject({
      totalOrders: 0,
      unitsSold: 0,
      grossRevenue: 0,
      items: [],
    });
  });

  it('adds quantity times price without float drift, ignoring the order total', () => {
    const totals = summarize([
      order('A', [{ quantity: 3, discountedPrice: 0.1 }]),
    ]);

    expect(totals.grossRevenue).toBe(0.3);
  });

  it('counts bundle units without a price apart, not gifts', () => {
    const totals = summarize([
      order('A', [
        { quantity: 2, discountedPrice: 0, promotionType: 'bundle_deal' },
        { modelId: '12', quantity: 1, discountedPrice: 10 },
        { modelId: '13', quantity: 1, discountedPrice: 0 },
      ]),
    ]);

    expect(totals).toMatchObject({
      unitsSold: 4,
      unpricedUnits: 2,
      grossRevenue: 10,
    });
  });

  it('groups by item and model, richest first, ties by numeric id', () => {
    const older = new Date('2026-11-01T12:00:00Z');
    const totals = summarize([
      order('A', [{ itemId: '9', modelId: '2' }], {
        createTime: older,
      }),
      order('B', [
        { itemId: '9', modelId: '2', itemName: 'Nome novo' },
        { itemId: '10', modelId: '1', discountedPrice: 20 },
        { itemId: '9', modelId: '10', discountedPrice: 20 },
        { itemId: '8', modelId: '1', discountedPrice: 50 },
      ]),
    ]);

    expect(
      totals.items.map((line) => [line.itemId, line.modelId, line.revenue]),
    ).toEqual([
      ['8', '1', 50],
      ['9', '2', 20],
      ['9', '10', 20],
      ['10', '1', 20],
    ]);
    expect(totals.items[1]).toMatchObject({
      itemName: 'Nome novo',
      units: 2,
      orders: 2,
    });
    expect(totals).toMatchObject({
      totalOrders: 2,
      unitsSold: 5,
      grossRevenue: 110,
    });
  });
});

describe('periodRange', () => {
  it('starts at midnight in Sao Paulo, today included', () => {
    const now = new Date('2026-12-08T02:00:00Z');

    expect(periodRange('7d', now)).toEqual({
      from: new Date('2026-12-01T03:00:00Z'),
      to: now,
    });
  });
});
