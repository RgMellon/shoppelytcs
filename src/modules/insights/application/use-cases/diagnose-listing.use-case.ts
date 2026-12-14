import { addDays, dayOf } from '../../../../common/calendar/sao-paulo-calendar';
import { ProductNotFoundError } from '../../../../common/errors/catalog.errors';
import {
  blockSignals,
  bySeverity,
  keywordMatches,
  listingSignals,
  marketSignals,
  shopSignals,
  type ListingSource,
  type MarketFigures,
} from '../../domain/listing-diagnosis';
import type { Period } from '../../domain/period';
import type { ProductCatalog } from '../../domain/product-catalog';
import type { ProductFiguresReader } from '../../domain/product-figures';

export class DiagnoseListingUseCase {
  constructor(
    private readonly listings: ListingSource,
    private readonly catalog: ProductCatalog,
    private readonly figures: ProductFiguresReader,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(userId: string, itemId: string) {
    const listing = await this.listings.read(userId, itemId);
    if (!listing) throw new ProductNotFoundError();
    const product = (await this.catalog.products(userId)).find(
      (candidate) => candidate.itemId === itemId,
    );
    const keywords = keywordMatches(listing.name, listing.keywords ?? []);
    const market = product
      ? await this.market(userId, itemId)
      : { sales: null, ads: null };
    return {
      itemId,
      name: listing.name,
      checkedAt: this.now().toISOString(),
      signals: bySeverity([
        ...blockSignals(listing.violation),
        ...listingSignals(listing, keywords, product?.variants ?? null),
        ...marketSignals(market, listing.extra?.views ?? null),
        ...shopSignals(listing.shopMetrics),
      ]),
      keywords,
      reviews: listing.reviews ?? [],
    };
  }

  private async market(userId: string, itemId: string): Promise<MarketFigures> {
    const [week, month, ads] = await Promise.all([
      this.figures.salesAndProfit(userId, itemId, this.lastDays(7)),
      this.figures.salesAndProfit(userId, itemId, this.lastDays(30)),
      this.figures.adsPerformance(userId, itemId, this.lastDays(30)),
    ]);
    return {
      sales: month.reasons.includes('orders_not_synced')
        ? null
        : { units7d: week.total.units, units30d: month.total.units },
      ads: ads.reasons.includes('ads_not_synced') ? null : ads,
    };
  }

  private lastDays(count: number): Period {
    const today = dayOf(this.now());
    return { from: addDays(today, -count), to: addDays(today, -1) };
  }
}
