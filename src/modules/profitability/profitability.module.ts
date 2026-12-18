import { Module } from '@nestjs/common';
import { AdsModule } from '../ads/ads.module';
import { ReadAdSpendUseCase } from '../ads/application/use-cases/read-ad-spend.use-case';
import { ReadCatalogUseCase } from '../catalog/application/use-cases/read-catalog.use-case';
import { CatalogModule } from '../catalog/catalog.module';
import { ReadSalesUseCase } from '../orders/application/use-cases/read-sales.use-case';
import { OrdersModule } from '../orders/orders.module';
import { GetProductProfitUseCase } from './application/use-cases/get-product-profit.use-case';
import { ListProductProfitsUseCase } from './application/use-cases/list-product-profits.use-case';
import { SummarizeProfitabilityUseCase } from './application/use-cases/summarize-profitability.use-case';
import { ListProfitabilityAlertsUseCase } from './application/use-cases/list-profitability-alerts.use-case';
import { BuildProfitabilityReportUseCase } from './application/use-cases/build-profitability-report.use-case';
import { SimulateUnitEconomicsUseCase } from './application/use-cases/simulate-unit-economics.use-case';
import { ReadProductFiguresUseCase } from './application/use-cases/read-product-figures.use-case';
import { SHOP_DATA, type ShopDataReader } from './domain/shop-data';
import { ModuleShopDataReader } from './infra/sources/module.shop-data.reader';
import { ProfitabilityController } from './interface/profitability.controller';

@Module({
  imports: [CatalogModule, OrdersModule, AdsModule],
  controllers: [ProfitabilityController],
  providers: [
    {
      provide: SHOP_DATA,
      inject: [ReadCatalogUseCase, ReadSalesUseCase, ReadAdSpendUseCase],
      useFactory: (
        catalog: ReadCatalogUseCase,
        sales: ReadSalesUseCase,
        ads: ReadAdSpendUseCase,
      ) => new ModuleShopDataReader(catalog, sales, ads),
    },
    {
      provide: GetProductProfitUseCase,
      inject: [SHOP_DATA],
      useFactory: (shop: ShopDataReader) => new GetProductProfitUseCase(shop),
    },
    {
      provide: ListProductProfitsUseCase,
      inject: [SHOP_DATA],
      useFactory: (shop: ShopDataReader) => new ListProductProfitsUseCase(shop),
    },
    {
      provide: SummarizeProfitabilityUseCase,
      inject: [SHOP_DATA],
      useFactory: (shop: ShopDataReader) =>
        new SummarizeProfitabilityUseCase(shop),
    },
    {
      provide: ListProfitabilityAlertsUseCase,
      inject: [SHOP_DATA],
      useFactory: (shop: ShopDataReader) =>
        new ListProfitabilityAlertsUseCase(shop),
    },
    {
      provide: BuildProfitabilityReportUseCase,
      inject: [SHOP_DATA],
      useFactory: (shop: ShopDataReader) =>
        new BuildProfitabilityReportUseCase(shop),
    },
    {
      provide: SimulateUnitEconomicsUseCase,
      useFactory: () => new SimulateUnitEconomicsUseCase(),
    },
    {
      provide: ReadProductFiguresUseCase,
      inject: [SHOP_DATA],
      useFactory: (shop: ShopDataReader) => new ReadProductFiguresUseCase(shop),
    },
  ],
  exports: [ReadProductFiguresUseCase],
})
export class ProfitabilityModule {}
