import type { CatalogOwner, Product, SyncedProduct } from './product';

export const CATALOG_REPOSITORY = Symbol('CATALOG_REPOSITORY');

export interface CatalogRepository {
  saveProduct(
    owner: CatalogOwner,
    product: SyncedProduct,
    syncedAt: Date,
  ): Promise<void>;
  findProduct(owner: CatalogOwner, itemId: string): Promise<Product | null>;
}
