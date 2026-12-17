import {
  offsetOf,
  type Page,
  type PageRequest,
} from '../../../../common/pagination';
import type {
  CatalogRepository,
  StatusFilter,
} from '../../domain/catalog.repository';
import { coverOf, minPrice, totalStock } from '../../domain/product';
import type { CatalogAccess } from '../catalog-access';

export interface ListProductsInput extends PageRequest {
  status?: StatusFilter;
  search?: string;
}

export interface ProductOverview {
  itemId: string;
  name: string;
  status: string;
  coverUrl: string | null;
  minPrice: number | null;
  totalStock: number;
}

export class ListProductsUseCase {
  constructor(
    private readonly catalog: CatalogRepository,
    private readonly access: CatalogAccess,
  ) {}

  async execute(
    userId: string,
    { status, search, page, pageSize }: ListProductsInput,
  ): Promise<Page<ProductOverview>> {
    const owner = await this.access.ownerOf(userId);
    if (!owner) return { items: [], page, pageSize, total: 0 };
    const { products, total } = await this.catalog.findProducts(owner, {
      status,
      search,
      skip: offsetOf({ page, pageSize }),
      take: pageSize,
    });
    const items = products.map((product) => ({
      itemId: product.itemId,
      name: product.name,
      status: product.status,
      coverUrl: coverOf(product),
      minPrice: minPrice(product),
      totalStock: totalStock(product),
    }));
    return { items, page, pageSize, total };
  }
}
