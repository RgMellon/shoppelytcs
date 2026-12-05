import { analyze, dataWindow } from '../../domain/analysis';
import { listProducts } from '../../domain/ordering';
import type { Period } from '../../domain/period';
import { LEGEND, LIMITATIONS } from '../../domain/report';
import type { ShopDataReader } from '../../domain/shop-data';
import { summarizeShop } from '../../domain/summary';
import { header } from '../header';

export class BuildProfitabilityReportUseCase {
  constructor(
    private readonly shop: ShopDataReader,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(userId: string, period: Period) {
    const now = this.now();
    const data = await this.shop.read(userId, dataWindow(period, now), now);
    const { window, products, complete } = analyze(data, period, now);
    return {
      generatedAt: now,
      ...header(period, window, data, complete),
      legend: LEGEND,
      limitations: LIMITATIONS,
      summary: summarizeShop(products, data.ads.campaigns, window),
      products: listProducts(products),
    };
  }
}
