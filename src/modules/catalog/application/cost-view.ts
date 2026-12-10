import {
  filamentCost,
  isCompleteCost,
  type ProductCost,
} from '../domain/product-cost';

export interface CostFields extends ProductCost {
  filamentCost: number | null;
}

export interface CostView extends CostFields {
  modelId: string;
  isComplete: boolean;
}

export function costFields(cost: ProductCost): CostFields {
  return { ...cost, filamentCost: filamentCost(cost) };
}

export function costView(modelId: string, cost: ProductCost): CostView {
  return { modelId, ...costFields(cost), isComplete: isCompleteCost(cost) };
}
