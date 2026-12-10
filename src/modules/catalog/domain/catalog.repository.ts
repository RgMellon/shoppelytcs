import type { CatalogOwner, Product, SyncedProduct } from './product';
import type { ProductCost } from './product-cost';
import type { CatalogState, SyncSummary } from './sync-run';

export const CATALOG_REPOSITORY = Symbol('CATALOG_REPOSITORY');

export interface FinishedRun {
  finishedAt: Date;
  summary: SyncSummary;
  coveredCatalog: boolean;
}

export type StatusFilter = 'active' | 'inactive';

export interface ProductQuery {
  status?: StatusFilter;
  search?: string;
  skip: number;
  take: number;
}

export interface CatalogRepository {
  listActiveProducts(owner: CatalogOwner): Promise<Product[]>;
  listProducts(owner: CatalogOwner): Promise<Product[]>;
  saveCost(
    owner: CatalogOwner,
    itemId: string,
    modelId: string,
    cost: ProductCost,
  ): Promise<void>;
  findProducts(
    owner: CatalogOwner,
    query: ProductQuery,
  ): Promise<{ products: Product[]; total: number }>;
  saveProduct(
    owner: CatalogOwner,
    product: SyncedProduct,
    syncedAt: Date,
  ): Promise<void>;
  findProduct(owner: CatalogOwner, itemId: string): Promise<Product | null>;
  listPresentItemIds(owner: CatalogOwner): Promise<string[]>;
  deactivate(owner: CatalogOwner, itemIds: string[]): Promise<void>;
  startRun(owner: CatalogOwner, startedAt: Date): Promise<void>;
  finishRun(owner: CatalogOwner, run: FinishedRun): Promise<void>;
  state(owner: CatalogOwner): Promise<CatalogState>;
}
