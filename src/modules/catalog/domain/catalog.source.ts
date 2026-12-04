import type { SyncedVariant } from './product';

export const CATALOG_SOURCE = Symbol('CATALOG_SOURCE');

export interface ProductDetail {
  itemId: string;
  name: string;
  status: string;
  hasModel: boolean;
  ownVariant: SyncedVariant | null;
}

export interface CatalogSession {
  shopId: bigint;
  listActiveItemIds(): Promise<string[]>;
  details(itemIds: string[]): Promise<Map<string, ProductDetail | null>>;
  variants(itemId: string): Promise<(SyncedVariant | null)[]>;
}

export interface CatalogSource {
  open(userId: string): Promise<CatalogSession>;
}
