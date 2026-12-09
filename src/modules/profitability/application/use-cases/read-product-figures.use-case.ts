import { ProductNotFoundError } from '../../../../common/errors/catalog.errors';
import {
  adsPerformance,
  salesAndProfit,
  sellingPrices,
  unitMargin,
} from '../../domain/product-figures';
import type { DayRange, ShopDataReader } from '../../domain/shop-data';

export class ReadProductFiguresUseCase {
  constructor(
    private readonly shop: ShopDataReader,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async product(userId: string, itemId: string, window: DayRange) {
    const { catalogSyncedAt } = await this.read(userId, itemId, window);
    return { catalogSyncedAt };
  }

  async salesAndProfit(userId: string, itemId: string, window: DayRange) {
    const { data, product } = await this.read(userId, itemId, window);
    return salesAndProfit(data, product, window);
  }

  async unitMargin(userId: string, itemId: string, window: DayRange) {
    const { product } = await this.read(userId, itemId, window);
    return unitMargin(product);
  }

  async adsPerformance(userId: string, itemId: string, window: DayRange) {
    const { data, product } = await this.read(userId, itemId, window);
    return adsPerformance(data, product, window);
  }

  async sellingPrices(userId: string, itemId: string, window: DayRange) {
    const { data, product } = await this.read(userId, itemId, window);
    return sellingPrices(data, product, window);
  }

  private async read(userId: string, itemId: string, window: DayRange) {
    const data = await this.shop.read(userId, window, this.now());
    const product = data.catalog.products.find((p) => p.itemId === itemId);
    if (!product) throw new ProductNotFoundError();
    return { data, product, catalogSyncedAt: data.catalog.syncedAt };
  }
}
