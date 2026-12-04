export interface ProductCost {
  filamentCost: number | null;
  energyCost: number | null;
  packagingCost: number | null;
  failureReserve: number | null;
  shopeeFeePct: number | null;
  notes: string | null;
}

export const COST_AMOUNTS = [
  'filamentCost',
  'energyCost',
  'packagingCost',
  'failureReserve',
  'shopeeFeePct',
] as const;

const REQUIRED = [
  'filamentCost',
  'energyCost',
  'packagingCost',
  'shopeeFeePct',
] as const;

export function isCompleteCost(cost: ProductCost | null): boolean {
  return cost !== null && REQUIRED.every((field) => cost[field] !== null);
}
