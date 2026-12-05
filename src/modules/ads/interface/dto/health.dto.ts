import type { Health } from '../../domain/metrics';

export interface HealthDto {
  expense: number;
  impressions: number;
  clicks: number;
  ctr: number | null;
  costPerClick: number | null;
  directOrders: number;
  directGmv: number;
  directRoas: number | null;
  directAcos: number | null;
  directConversionRate: number | null;
  directCostPerOrder: number | null;
}

export namespace HealthDto {
  export function from(health: Health): HealthDto {
    const { direct } = health;
    return {
      expense: health.expense,
      impressions: health.impressions,
      clicks: health.clicks,
      ctr: health.ctr,
      costPerClick: health.costPerClick,
      directOrders: direct.orders,
      directGmv: direct.gmv,
      directRoas: direct.roas,
      directAcos: direct.acos,
      directConversionRate: direct.conversionRate,
      directCostPerOrder: direct.costPerOrder,
    };
  }
}
