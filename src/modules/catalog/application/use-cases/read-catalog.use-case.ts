import type { CatalogRepository } from '../../domain/catalog.repository';
import {
  ACTIVE_STATUS,
  DEFAULT_MODEL_ID,
  type Product,
  type Variant,
} from '../../domain/product';
import { filamentCost, isCompleteCost } from '../../domain/product-cost';
import type { CatalogAccess } from '../catalog-access';

export class ReadCatalogUseCase {
  constructor(
    private readonly catalog: CatalogRepository,
    private readonly access: CatalogAccess,
  ) {}

  async execute(userId: string) {
    const owner = await this.access.ownerOf(userId);
    if (!owner) return { syncedAt: null, products: [] };
    const [products, state] = await Promise.all([
      this.catalog.listProducts(owner),
      this.catalog.state(owner),
    ]);
    return { syncedAt: state.lastSyncedAt, products: products.map(toProduct) };
  }
}

function toProduct(product: Product) {
  return {
    itemId: product.itemId,
    name: product.name,
    isActive: product.status === ACTIVE_STATUS,
    singleModelId: product.hasModel ? null : DEFAULT_MODEL_ID,
    syncedAt: product.syncedAt,
    variants: product.variants.map(toVariant),
  };
}

function toVariant(variant: Variant) {
  const { cost } = variant;
  return {
    modelId: variant.modelId,
    name: variant.name,
    isActive: variant.isActive,
    stockAvailable: variant.stockAvailable,
    price: variant.price,
    originalPrice: variant.originalPrice,
    cost: isCompleteCost(cost)
      ? {
          filamentCost: filamentCost(cost!)!,
          energyCost: cost!.energyCost!,
          packagingCost: cost!.packagingCost!,
          failureReserve: cost!.failureReserve ?? 0,
        }
      : null,
  };
}
