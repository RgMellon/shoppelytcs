import { ProductNotFoundError } from '../../../../common/errors/catalog.errors';
import {
  blockSignals,
  bySeverity,
  keywordMatches,
  listingSignals,
  shopSignals,
  type ListingSource,
} from '../../domain/listing-diagnosis';
import type { ProductCatalog } from '../../domain/product-catalog';

export class DiagnoseListingUseCase {
  constructor(
    private readonly listings: ListingSource,
    private readonly catalog: ProductCatalog,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(userId: string, itemId: string) {
    const listing = await this.listings.read(userId, itemId);
    if (!listing) throw new ProductNotFoundError();
    const product = (await this.catalog.products(userId)).find(
      (candidate) => candidate.itemId === itemId,
    );
    const keywords = keywordMatches(listing.name, listing.keywords ?? []);
    return {
      itemId,
      name: listing.name,
      checkedAt: this.now().toISOString(),
      signals: bySeverity([
        ...blockSignals(listing.violation),
        ...listingSignals(listing, keywords, product?.variants ?? null),
        ...shopSignals(listing.shopMetrics),
      ]),
      keywords,
      reviews: listing.reviews ?? [],
    };
  }
}
