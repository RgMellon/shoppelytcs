import { isCompleteCost, type ProductCost } from '../domain/product-cost';

export interface CostView extends ProductCost {
  modelId: string;
  isComplete: boolean;
}

export function costView(modelId: string, cost: ProductCost): CostView {
  return { modelId, ...cost, isComplete: isCompleteCost(cost) };
}
