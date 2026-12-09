export interface ProductCost {
  filamentGrams: number | null;
  filamentPricePerKg: number | null;
  energyCost: number | null;
  packagingCost: number | null;
  failureReserve: number | null;
  notes: string | null;
}

export const COST_AMOUNTS = [
  'filamentGrams',
  'filamentPricePerKg',
  'energyCost',
  'packagingCost',
  'failureReserve',
] as const;

const REQUIRED = [
  'filamentGrams',
  'filamentPricePerKg',
  'energyCost',
  'packagingCost',
] as const;

export function isCompleteCost(cost: ProductCost | null): boolean {
  return cost !== null && REQUIRED.every((field) => cost[field] !== null);
}

export function filamentCost({
  filamentGrams,
  filamentPricePerKg,
}: ProductCost): number | null {
  if (filamentGrams === null || filamentPricePerKg === null) return null;
  const exact =
    BigInt(Math.round(filamentGrams * 100)) *
    BigInt(Math.round(filamentPricePerKg * 100));
  return Number((exact + 50_000n) / 100_000n) / 100;
}
