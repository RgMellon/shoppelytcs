export const LISTING_SOURCE = Symbol('LISTING_SOURCE');

export type Pillar = 'block' | 'listing' | 'market' | 'shop';
export type SignalStatus = 'problem' | 'attention' | 'ok' | 'not_enough_data';
export type SignalSource = 'shopee' | 'reference';

export interface Signal {
  pillar: Pillar;
  code: string;
  status: SignalStatus;
  source: SignalSource;
  value: unknown;
  reference: unknown;
}

export interface ShopMetric {
  name: string;
  current: number | null;
  target: { value: number; comparator: string } | null;
}

export interface Listing {
  name: string;
  violation: Record<string, unknown>;
  shopMetrics: ShopMetric[] | null;
}

export interface ListingSource {
  read(userId: string, itemId: string): Promise<Listing | null>;
}

const ITEM_STATUS: Record<string, SignalStatus> = {
  NORMAL: 'ok',
  BANNED: 'problem',
  SHOPEE_DELETE: 'problem',
  REVIEWING: 'attention',
  UNLIST: 'attention',
  SELLER_DELETE: 'attention',
};

const ORDER: SignalStatus[] = ['problem', 'attention', 'not_enough_data', 'ok'];

const COMPARATORS: Record<string, (value: number, target: number) => boolean> =
  {
    '<': (value, target) => value < target,
    '<=': (value, target) => value <= target,
    '>': (value, target) => value > target,
    '>=': (value, target) => value >= target,
    '=': (value, target) => value === target,
  };

export function blockSignals(violation: Record<string, unknown>): Signal[] {
  const value = Object.fromEntries(
    Object.entries(violation).filter(
      ([field]) => field !== 'item_id' && field !== 'item_name',
    ),
  );
  const status = ITEM_STATUS[String(value.item_status)] ?? 'attention';
  const deboost =
    typeof value.deboost === 'boolean'
      ? value.deboost
        ? 'problem'
        : 'ok'
      : 'not_enough_data';
  const block = { pillar: 'block', source: 'shopee', reference: null } as const;
  return [
    { ...block, code: 'item_status', status, value },
    { ...block, code: 'deboost', status: deboost, value },
  ];
}

export function shopSignals(metrics: ShopMetric[] | null): Signal[] {
  const shop = { pillar: 'shop', source: 'shopee' } as const;
  if (!metrics) {
    return [
      {
        ...shop,
        code: 'shop_performance',
        status: 'not_enough_data',
        value: null,
        reference: null,
      },
    ];
  }
  return metrics
    .filter((metric) => metric.current !== null)
    .map(({ name, current, target }) => {
      const meets = target && COMPARATORS[target.comparator];
      return {
        ...shop,
        code: name,
        status: !meets
          ? 'not_enough_data'
          : meets(current!, target.value)
            ? 'ok'
            : 'problem',
        value: current,
        reference: target,
      };
    });
}

export function bySeverity(signals: Signal[]): Signal[] {
  return [...signals].sort(
    (a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status),
  );
}
