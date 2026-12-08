import type { CatalogRepository } from '../../domain/catalog.repository';
import { activeVariants } from '../../domain/product';
import { isCompleteCost } from '../../domain/product-cost';
import type { CatalogAccess } from '../catalog-access';
import { costFields } from '../cost-view';
import { findOwnedProduct } from '../find-variant';

export class ListProductCostsUseCase {
  constructor(
    private readonly catalog: CatalogRepository,
    private readonly access: CatalogAccess,
  ) {}

  async execute(userId: string, itemId: string) {
    const { product } = await findOwnedProduct(
      this.catalog,
      this.access,
      userId,
      itemId,
    );
    return {
      itemId,
      variants: activeVariants(product).map(({ modelId, name, cost }) => ({
        modelId,
        name,
        cost: cost && costFields(cost),
        isComplete: isCompleteCost(cost),
      })),
    };
  }
}
