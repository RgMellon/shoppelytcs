import {
  blockSignals,
  bySeverity,
  shopSignals,
  type Signal,
  type ShopMetric,
} from './listing-diagnosis';

const violation = (item_status: string, deboost = false) => ({
  item_id: 1,
  item_name: 'Saboneteira',
  item_status,
  deboost,
});

const statusOf = (signals: Signal[], code: string) =>
  signals.find((signal) => signal.code === code)?.status;

describe('blockSignals', () => {
  it.each([
    ['BANNED', 'problem'],
    ['SHOPEE_DELETE', 'problem'],
    ['REVIEWING', 'attention'],
    ['UNLIST', 'attention'],
    ['SELLER_DELETE', 'attention'],
    ['NORMAL', 'ok'],
    ['SOMETHING_NEW', 'attention'],
  ])('reads %s as %s', (status, expected) => {
    expect(statusOf(blockSignals(violation(status)), 'item_status')).toBe(
      expected,
    );
  });

  it('passes on every field Shopee sends but the id and name', () => {
    const [status, deboost] = blockSignals({
      ...violation('BANNED', true),
      reason: 'prohibited',
    });

    const value = {
      item_status: 'BANNED',
      deboost: true,
      reason: 'prohibited',
    };
    expect(status).toEqual({
      pillar: 'block',
      code: 'item_status',
      status: 'problem',
      source: 'shopee',
      value,
      reference: null,
    });
    expect(deboost).toMatchObject({
      status: 'problem',
      source: 'shopee',
      value,
    });
  });

  it('reads deboost false as ok', () => {
    expect(statusOf(blockSignals(violation('NORMAL')), 'deboost')).toBe('ok');
  });
});

describe('shopSignals', () => {
  const metric = (
    name: string,
    current: number | null,
    value: number,
    comparator: string,
  ): ShopMetric => ({ name, current, target: { value, comparator } });

  it.each([
    [metric('late_shipment_rate', 6, 5, '<'), 'problem'],
    [metric('late_shipment_rate', 5, 5, '<'), 'problem'],
    [metric('late_shipment_rate', 4.9, 5, '<'), 'ok'],
    [metric('response_rate', 60, 60, '>='), 'ok'],
    [metric('response_rate', 59.9, 60, '>='), 'problem'],
    [metric('pre_order_listing_rate', 20, 20, '<='), 'ok'],
    [metric('pre_order_listing_rate', 20.1, 20, '<='), 'problem'],
  ])('compares %o as %s', (input, expected) => {
    expect(shopSignals([input])).toEqual([
      {
        pillar: 'shop',
        code: input.name,
        status: expected,
        source: 'shopee',
        value: input.current,
        reference: input.target,
      },
    ]);
  });

  it('leaves out a metric with no current period', () => {
    expect(shopSignals([metric('shop_rating', null, 4.5, '>=')])).toEqual([]);
  });

  it('marks an unread shop health as not enough data', () => {
    expect(shopSignals(null)).toEqual([
      expect.objectContaining({
        pillar: 'shop',
        code: 'shop_performance',
        status: 'not_enough_data',
      }),
    ]);
  });
});

describe('bySeverity', () => {
  it('puts problems first, then attention, not enough data and ok', () => {
    const signal = (code: string, status: Signal['status']): Signal => ({
      pillar: 'shop',
      code,
      status,
      source: 'shopee',
      value: null,
      reference: null,
    });

    const sorted = bySeverity([
      signal('a', 'ok'),
      signal('b', 'not_enough_data'),
      signal('c', 'attention'),
      signal('d', 'problem'),
      signal('e', 'problem'),
    ]);

    expect(sorted.map((s) => s.code)).toEqual(['d', 'e', 'c', 'b', 'a']);
  });
});
