import { ProductNotFoundError } from '../../../../common/errors/catalog.errors';
import type { CatalogRepository } from '../../domain/catalog.repository';
import { activeVariants } from '../../domain/product';
import type { CatalogAccess } from '../catalog-access';

export class GetProductUseCase {
  constructor(
    private readonly catalog: CatalogRepository,
    private readonly access: CatalogAccess,
  ) {}

  async execute(userId: string, itemId: string) {
    const owner = await this.access.ownerOf(userId);
    const product = owner && (await this.catalog.findProduct(owner, itemId));
    if (!product) throw new ProductNotFoundError();
    return { ...product, variants: activeVariants(product) };
  }
}
