import { ProductNotFoundError } from '../../../../common/errors/catalog.errors';
import {
  blockSignals,
  bySeverity,
  shopSignals,
  type ListingSource,
} from '../../domain/listing-diagnosis';

export class DiagnoseListingUseCase {
  constructor(
    private readonly listings: ListingSource,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(userId: string, itemId: string) {
    const listing = await this.listings.read(userId, itemId);
    if (!listing) throw new ProductNotFoundError();
    return {
      itemId,
      name: listing.name,
      checkedAt: this.now().toISOString(),
      signals: bySeverity([
        ...blockSignals(listing.violation),
        ...shopSignals(listing.shopMetrics),
      ]),
    };
  }
}
