import { offsetOf, type PageRequest } from '../../../../common/pagination';
import { analyze, dataWindow } from '../../domain/analysis';
import { listProducts } from '../../domain/ordering';
import type { Period } from '../../domain/period';
import type { ProductState } from '../../domain/profit';
import type { ShopDataReader } from '../../domain/shop-data';
import { header } from '../header';
import { withoutVariants } from '../views';

export interface ProductListQuery extends PageRequest {
  period: Period;
  status?: ProductState;
}

export class ListProductProfitsUseCase {
  constructor(
    private readonly shop: ShopDataReader,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(userId: string, query: ProductListQuery) {
    const { period, status, page, pageSize } = query;
    const now = this.now();
    const data = await this.shop.read(userId, dataWindow(period, now), now);
    const { window, products, complete } = analyze(data, period, now);
    const found = listProducts(products, status);
    const offset = offsetOf(query);
    return {
      ...header(period, window, data, complete),
      items: found.slice(offset, offset + pageSize).map(withoutVariants),
      page,
      pageSize,
      total: found.length,
    };
  }
}
