export const SHOP_DATA = Symbol('SHOP_DATA');

export interface UnitCost {
  filamentCost: number;
  energyCost: number;
  packagingCost: number;
  failureReserve: number;
}

export interface CatalogVariant {
  modelId: string;
  name: string | null;
  isActive: boolean;
  stockAvailable: number;
  price: number | null;
  originalPrice: number | null;
  cost: UnitCost | null;
}

export interface CatalogProduct {
  itemId: string;
  name: string;
  isActive: boolean;
  singleModelId: string | null;
  syncedAt: Date | null;
  variants: CatalogVariant[];
}

export interface Catalog {
  syncedAt: Date | null;
  products: CatalogProduct[];
}

export interface SoldItem {
  itemId: string;
  modelId: string;
  itemName: string | null;
  modelName: string | null;
  quantity: number;
  price: number;
  originalPrice: number | null;
  promotionType: string | null;
  soldAt: Date;
}

export interface Sales {
  coveredFrom: Date | null;
  syncedAt: Date | null;
  failedOrders: number;
  items: SoldItem[];
}

export interface AdDay {
  date: string;
  expense: number;
  directGmv: number;
  directOrders: number;
}

export interface AdCampaign {
  campaignId: string;
  itemIds: string[];
  isRunning: boolean;
  hasUnreadSettings: boolean;
  hasUnknownItems: boolean;
  failedDays: string[];
  days: AdDay[];
}

export interface AdSpend {
  syncedAt: Date | null;
  coveredDays: string[];
  campaigns: AdCampaign[];
}

export interface ShopData {
  catalog: Catalog;
  sales: Sales;
  ads: AdSpend;
}

export interface ShopDataReader {
  read(userId: string, window: DayRange, now: Date): Promise<ShopData>;
}

export interface DayRange {
  from: string;
  to: string;
}
