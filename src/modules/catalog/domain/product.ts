import type { ProductCost } from './product-cost';

export const ACTIVE_STATUS = 'NORMAL';
export const INACTIVE_STATUS = 'INACTIVE';
export const DEFAULT_MODEL_ID = '0';

export interface CatalogOwner {
  userId: string;
  shopId: bigint;
}

export interface SyncedVariant {
  modelId: string;
  name: string | null;
  price: number | null;
  originalPrice: number | null;
  stockAvailable: number;
  stockReserved: number;
  tierIndex: number[];
}

export interface ProductOption {
  tier: number;
  position: number;
  name: string;
  imageUrl: string | null;
}

export interface SyncedProduct {
  itemId: string;
  name: string;
  status: string;
  hasModel: boolean;
  images: string[];
  options: ProductOption[];
  variants: SyncedVariant[];
}

export interface Variant extends SyncedVariant {
  isActive: boolean;
  cost: ProductCost | null;
}

export interface Product extends Omit<SyncedProduct, 'variants'> {
  syncedAt: Date | null;
  variants: Variant[];
}

export function coverOf(product: Product): string | null {
  return product.images[0] ?? null;
}

export function imageOf(product: Product, variant: Variant): string | null {
  const images = variant.tierIndex.map(
    (position, tier) =>
      product.options.find(
        (option) => option.tier === tier && option.position === position,
      )?.imageUrl ?? null,
  );
  return images.find((url) => url !== null) ?? null;
}

export function activeVariants(product: Product): Variant[] {
  return product.variants.filter((variant) => variant.isActive);
}

export function minPrice(product: Product): number | null {
  const prices = activeVariants(product)
    .map((variant) => variant.price)
    .filter((price) => price !== null);
  return prices.length ? Math.min(...prices) : null;
}

export function totalStock(product: Product): number {
  return activeVariants(product).reduce(
    (total, variant) => total + variant.stockAvailable,
    0,
  );
}
