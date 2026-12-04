import { ProductCostNotFoundError } from '../../../../common/errors/catalog.errors';
import type { CatalogRepository } from '../../domain/catalog.repository';
import type { CatalogAccess } from '../catalog-access';
import { costView } from '../cost-view';
import { findOwnedVariant } from '../find-variant';

export class GetCostUseCase {
  constructor(
    private readonly catalog: CatalogRepository,
    private readonly access: CatalogAccess,
  ) {}

  async execute(userId: string, itemId: string, modelId: string) {
    const { variant } = await findOwnedVariant(
      this.catalog,
      this.access,
      userId,
      itemId,
      modelId,
    );
    if (!variant.cost) throw new ProductCostNotFoundError();
    return costView(modelId, variant.cost);
  }
}
