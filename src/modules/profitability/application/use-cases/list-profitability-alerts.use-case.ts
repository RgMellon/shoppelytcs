import { offsetOf, type PageRequest } from '../../../../common/pagination';
import { analyze, dataWindow } from '../../domain/analysis';
import { listAlerts } from '../../domain/ordering';
import type { Period } from '../../domain/period';
import type { ShopDataReader } from '../../domain/shop-data';
import { header } from '../header';
import { withoutVariants } from '../views';

export class ListProfitabilityAlertsUseCase {
  constructor(
    private readonly shop: ShopDataReader,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(userId: string, query: PageRequest & { period: Period }) {
    const { period, page, pageSize } = query;
    const now = this.now();
    const data = await this.shop.read(userId, dataWindow(period, now), now);
    const { window, products, complete } = analyze(data, period, now);
    const alerts = listAlerts(products);
    const offset = offsetOf(query);
    return {
      ...header(period, window, data, complete),
      items: alerts.slice(offset, offset + pageSize).map(withoutVariants),
      page,
      pageSize,
      total: alerts.length,
    };
  }
}
