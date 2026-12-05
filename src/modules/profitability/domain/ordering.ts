import type { ProductProfit, ProductState } from './profit';

type Ranked = Pick<
  ProductProfit,
  'itemId' | 'netProfit' | 'revenue' | 'status'
>;

export function listProducts<T extends Ranked>(
  products: T[],
  status?: ProductState,
) {
  return products
    .filter((product) => !status || product.status === status)
    .sort(byProfit);
}

function byProfit(a: Ranked, b: Ranked) {
  if (a.netProfit === null || b.netProfit === null) {
    if (a.netProfit !== null) return -1;
    if (b.netProfit !== null) return 1;
    return b.revenue - a.revenue || compareItems(a, b);
  }
  return a.netProfit - b.netProfit || compareItems(a, b);
}

type Alertable = Pick<
  ProductProfit,
  'itemId' | 'netProfit' | 'revenue' | 'adsExpense'
> & { diagnoses: { severity: string }[] };

export function listAlerts<T extends Alertable>(products: T[]) {
  return products
    .filter((product) =>
      product.diagnoses.some((found) => found.severity !== 'info'),
    )
    .sort(byImpact);
}

function byImpact(a: Alertable, b: Alertable) {
  const lossOfA = Math.min(a.netProfit ?? 0, 0);
  const lossOfB = Math.min(b.netProfit ?? 0, 0);
  return (
    lossOfA - lossOfB ||
    b.adsExpense - a.adsExpense ||
    b.revenue - a.revenue ||
    compareItems(a, b)
  );
}

export function compareItems(a: { itemId: string }, b: { itemId: string }) {
  const difference = BigInt(a.itemId) - BigInt(b.itemId);
  return difference > 0n ? 1 : difference < 0n ? -1 : 0;
}
