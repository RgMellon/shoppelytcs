import type { CatalogRepository } from '../../domain/catalog.repository';
import { activeVariants } from '../../domain/product';
import type { CatalogAccess } from '../catalog-access';
import { findOwnedProduct } from '../find-variant';

export class GetProductUseCase {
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
    return { ...product, variants: activeVariants(product) };
  }
}
