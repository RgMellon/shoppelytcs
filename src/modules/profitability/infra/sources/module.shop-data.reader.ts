import type { ReadAdSpendUseCase } from '../../../ads/application/use-cases/read-ad-spend.use-case';
import type { ReadCatalogUseCase } from '../../../catalog/application/use-cases/read-catalog.use-case';
import type { ReadSalesUseCase } from '../../../orders/application/use-cases/read-sales.use-case';
import { instantsOf } from '../../domain/period';
import type {
  DayRange,
  ShopData,
  ShopDataReader,
} from '../../domain/shop-data';

export class ModuleShopDataReader implements ShopDataReader {
  constructor(
    private readonly catalog: ReadCatalogUseCase,
    private readonly sales: ReadSalesUseCase,
    private readonly ads: ReadAdSpendUseCase,
  ) {}

  async read(userId: string, window: DayRange, now: Date): Promise<ShopData> {
    const [catalog, sales, ads] = await Promise.all([
      this.catalog.execute(userId),
      this.sales.execute(userId, instantsOf(window), now),
      this.ads.execute(userId, window),
    ]);
    return { catalog, sales, ads };
  }
}
