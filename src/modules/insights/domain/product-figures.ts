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

export interface UnitMargin extends Completeness {
  variants: {
    name: string | null;
    price: number | null;
    originalPrice: number | null;
    fee: number | null;
    unitCost: number | null;
    margin: number | null;
    stock: number;
  }[];
}

export interface AdNumbers {
  expense: number;
  directOrders: number;
  directSales: number;
}

export interface AdsPerformance extends Completeness, AdNumbers {
  impressions: number;
  clicks: number;
  roas: number | null;
  breakEvenRoas: number | null;
  costPerDirectOrder: number | null;
  salesNeededWithoutAds: number | null;
  days: (AdNumbers & { date: string })[];
  stock: { name: string | null; stock: number }[];
}

export interface SellingPrices extends Completeness {
  variants: {
    name: string | null;
    prices: {
      price: number;
      originalPrice: number | null;
      promotion: string | null;
      units: number;
    }[];
  }[];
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
  unitMargin(
    userId: string,
    itemId: string,
    period: Period,
  ): Promise<UnitMargin>;
  adsPerformance(
    userId: string,
    itemId: string,
    period: Period,
  ): Promise<AdsPerformance>;
  sellingPrices(
    userId: string,
    itemId: string,
    period: Period,
  ): Promise<SellingPrices>;
}
