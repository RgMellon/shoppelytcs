import type { Period } from './period';

export const PRODUCT_FIGURES = Symbol('PRODUCT_FIGURES');

export type MissingReason =
  | 'orders_not_synced'
  | 'ads_not_synced'
  | 'orders_failed'
  | 'free_items'
  | 'missing_cost'
  | 'missing_price';

export interface Completeness {
  complete: boolean;
  reasons: MissingReason[];
}

export interface ProfitLine {
  units: number;
  revenue: number;
  fee: number | null;
  productionCost: number | null;
  ads: number;
  profit: number | null;
  marginPct: number | null;
}

export interface SalesAndProfit extends Completeness {
  variants: (ProfitLine & {
    name: string | null;
    feeTiers: { percent: number; fixed: number }[];
  })[];
  total: ProfitLine;
  adsWithoutSales: boolean;
  shopAds: number;
  productAds: number;
}

export interface ProductFiguresReader {
  product(
    userId: string,
    itemId: string,
    period: Period,
  ): Promise<{ catalogSyncedAt: Date | null }>;
  salesAndProfit(
    userId: string,
    itemId: string,
    period: Period,
  ): Promise<SalesAndProfit>;
}
