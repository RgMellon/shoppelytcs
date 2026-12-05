import { ProductNotFoundError } from '../../../../common/errors/catalog.errors';
import { dataWindow, findProduct } from '../../domain/analysis';
import type { Period } from '../../domain/period';
import type { ShopDataReader } from '../../domain/shop-data';
import { header } from '../header';
import { withoutVariants } from '../views';

export class GetProductProfitUseCase {
  constructor(
    private readonly shop: ShopDataReader,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(userId: string, itemId: string, period: Period) {
    const now = this.now();
    const data = await this.shop.read(userId, dataWindow(period, now), now);
    const { window, product } = findProduct(data, itemId, period, now);
    if (!product) throw new ProductNotFoundError();
    return {
      ...header(period, window, data, product.complete),
      product: withoutVariants(product),
      variants: product.variants,
    };
  }
}
