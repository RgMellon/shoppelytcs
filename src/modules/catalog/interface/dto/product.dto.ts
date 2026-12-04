import type { Product } from '../../domain/product';

export interface ProductDto {
  itemId: string;
  name: string;
  status: string;
  hasModel: boolean;
  syncedAt: string | null;
  variants: ProductDto.Variant[];
}

export namespace ProductDto {
  export interface Variant {
    modelId: string;
    name: string | null;
    price: number | null;
    originalPrice: number | null;
    stockAvailable: number;
    stockReserved: number;
  }

  export function from(product: Product): ProductDto {
    return {
      itemId: product.itemId,
      name: product.name,
      status: product.status,
      hasModel: product.hasModel,
      syncedAt: product.syncedAt?.toISOString() ?? null,
      variants: product.variants.map((variant) => ({
        modelId: variant.modelId,
        name: variant.name,
        price: variant.price,
        originalPrice: variant.originalPrice,
        stockAvailable: variant.stockAvailable,
        stockReserved: variant.stockReserved,
      })),
    };
  }
}
