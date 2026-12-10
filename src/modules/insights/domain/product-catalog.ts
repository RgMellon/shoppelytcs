export const PRODUCT_CATALOG = Symbol('PRODUCT_CATALOG');

export interface CatalogProduct {
  itemId: string;
  name: string;
  isActive: boolean;
}

export interface ProductCatalog {
  products(userId: string): Promise<CatalogProduct[]>;
}
