import {
  offsetOf,
  type Page,
  type PageRequest,
} from '../../../../common/pagination';
import type { CatalogRepository } from '../../domain/catalog.repository';
import { activeVariants } from '../../domain/product';
import { isCompleteCost } from '../../domain/product-cost';
import type { CatalogAccess } from '../catalog-access';

export interface PendingProduct {
  itemId: string;
  name: string;
  status: string;
  variants: { modelId: string; name: string | null; hasCost: boolean }[];
}

export class ListMissingCostsUseCase {
  constructor(
    private readonly catalog: CatalogRepository,
    private readonly access: CatalogAccess,
  ) {}

  async execute(
    userId: string,
    { page, pageSize }: PageRequest,
  ): Promise<Page<PendingProduct>> {
    const owner = await this.access.ownerOf(userId);
    const products = owner ? await this.catalog.listActiveProducts(owner) : [];
    const pending = products
      .map((product) => ({
        itemId: product.itemId,
        name: product.name,
        status: product.status,
        variants: activeVariants(product)
          .filter((variant) => !isCompleteCost(variant.cost))
          .map(({ modelId, name, cost }) => ({
            modelId,
            name,
            hasCost: cost !== null,
          })),
      }))
      .filter((product) => product.variants.length);
    const start = offsetOf({ page, pageSize });
    return {
      items: pending.slice(start, start + pageSize),
      page,
      pageSize,
      total: pending.length,
    };
  }
}
