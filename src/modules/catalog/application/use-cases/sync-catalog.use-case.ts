import { ShopeeRequestFailedError } from '../../../../common/errors/shopee.errors';
import type { CatalogRepository } from '../../domain/catalog.repository';
import type {
  CatalogSession,
  CatalogSource,
  ProductDetail,
} from '../../domain/catalog.source';
import type { CatalogOwner } from '../../domain/product';
import { assembleProduct } from '../../domain/product-assembly';

const DETAIL_CHUNK = 50;

export interface SyncSummary {
  status: 'success' | 'partial' | 'failed';
  productsFound: number;
  productsSaved: number;
  variantsSaved: number;
  productsFailed: number;
  productsDeactivated: number;
  errors: SyncError[];
}

export interface SyncError {
  itemId: string | null;
  code: string;
}

export class SyncCatalogUseCase {
  constructor(
    private readonly catalog: CatalogRepository,
    private readonly source: CatalogSource,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(userId: string): Promise<SyncSummary> {
    const session = await this.source.open(userId);
    const owner = { userId, shopId: session.shopId };
    const itemIds = await session.listActiveItemIds();
    const summary: SyncSummary = {
      status: 'success',
      productsFound: itemIds.length,
      productsSaved: 0,
      variantsSaved: 0,
      productsFailed: 0,
      productsDeactivated: 0,
      errors: [],
    };

    for (let start = 0; start < itemIds.length; start += DETAIL_CHUNK) {
      const chunk = itemIds.slice(start, start + DETAIL_CHUNK);
      const details = await session.details(chunk);
      for (const itemId of chunk) {
        await this.syncProduct(session, owner, details.get(itemId), summary);
      }
    }

    if (summary.errors.length) {
      summary.status = summary.productsSaved ? 'partial' : 'failed';
    }
    return summary;
  }

  private async syncProduct(
    session: CatalogSession,
    owner: CatalogOwner,
    detail: ProductDetail | null | undefined,
    summary: SyncSummary,
  ) {
    if (!detail) throw new ShopeeRequestFailedError('unexpected_response');
    const product = assembleProduct(
      detail,
      await session.variants(detail.itemId),
    );
    if (!product) throw new ShopeeRequestFailedError('unexpected_response');
    await this.catalog.saveProduct(owner, product, this.now());
    summary.productsSaved += 1;
    summary.variantsSaved += product.variants.length;
  }
}
