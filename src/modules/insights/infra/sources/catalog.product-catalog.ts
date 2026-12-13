import type { ReadCatalogUseCase } from '../../../catalog/application/use-cases/read-catalog.use-case';
import type { ProductCatalog } from '../../domain/product-catalog';

export class CatalogProductCatalog implements ProductCatalog {
  constructor(private readonly catalog: ReadCatalogUseCase) {}

  async products(userId: string) {
    const { products } = await this.catalog.execute(userId);
    return products.map(({ itemId, name, isActive, variants }) => ({
      itemId,
      name,
      isActive,
      variants: variants.map((variant) => ({
        name: variant.name ?? name,
        isActive: variant.isActive,
        stockAvailable: variant.stockAvailable,
      })),
    }));
  }
}
