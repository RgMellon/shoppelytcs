export interface ProductCost {
  unitCost: number | null;
  packagingCost: number | null;
  notes: string | null;
}

export const COST_AMOUNTS = ['unitCost', 'packagingCost'] as const;

export function isCompleteCost(cost: ProductCost | null): boolean {
  return cost !== null && COST_AMOUNTS.every((field) => cost[field] !== null);
}
