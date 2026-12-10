import { addDays, dayOf } from '../../src/common/calendar/sao-paulo-calendar';
import type {
  AdCampaign,
  AdDay,
  CatalogProduct,
  CatalogVariant,
  ShopData,
  SoldItem,
  UnitCost,
} from '../../src/modules/profitability/domain/shop-data';

export const NOW = new Date('2026-12-05T15:00:00Z');

export const dayBack = (days: number) => addDays(dayOf(NOW), -days);

export const noonBack = (days: number) =>
  new Date(`${dayBack(days)}T15:00:00Z`);

export const COST: UnitCost = {
  filamentCost: 3.5,
  energyCost: 1.5,
  packagingCost: 2,
  failureReserve: 0.5,
};

export function variant(over: Partial<CatalogVariant> = {}): CatalogVariant {
  return {
    modelId: '11',
    name: 'Azul',
    isActive: true,
    stockAvailable: 5,
    price: 50,
    originalPrice: 60,
    cost: COST,
    ...over,
  };
}

export function product(over: Partial<CatalogProduct> = {}): CatalogProduct {
  return {
    itemId: '100',
    name: 'Vaso',
    isActive: true,
    singleModelId: null,
    syncedAt: noonBack(1),
    variants: [variant()],
    ...over,
  };
}

export function sale(over: Partial<SoldItem> = {}): SoldItem {
  return {
    itemId: '100',
    modelId: '11',
    itemName: 'Vaso',
    modelName: 'Azul',
    quantity: 10,
    price: 50,
    originalPrice: 60,
    promotionType: null,
    soldAt: noonBack(2),
    ...over,
  };
}

export function adDay(back: number, over: Partial<AdDay> = {}): AdDay {
  return {
    date: dayBack(back),
    expense: 80,
    directGmv: 160,
    directOrders: 2,
    ...over,
  };
}

export function campaign(over: Partial<AdCampaign> = {}): AdCampaign {
  return {
    campaignId: '1',
    itemIds: ['100'],
    isRunning: true,
    hasUnreadSettings: false,
    hasUnknownItems: false,
    failedDays: [],
    days: [adDay(2)],
    ...over,
  };
}

export function shop({
  products = [product()],
  items = [sale()],
  campaigns = [campaign()],
  coveredBack = 90,
}: {
  products?: CatalogProduct[];
  items?: SoldItem[];
  campaigns?: AdCampaign[];
  coveredBack?: number;
} = {}): ShopData {
  return {
    catalog: { syncedAt: noonBack(1), products },
    sales: {
      coveredFrom: new Date(`${dayBack(coveredBack)}T03:00:00Z`),
      syncedAt: noonBack(0),
      failedOrders: 0,
      items,
    },
    ads: {
      syncedAt: noonBack(0),
      coveredDays: Array.from({ length: coveredBack }, (_, i) =>
        dayBack(i + 1),
      ),
      campaigns,
    },
  };
}
