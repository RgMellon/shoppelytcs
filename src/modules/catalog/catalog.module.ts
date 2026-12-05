import { Module } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { type Pacer, sleep } from '../../common/shopee/pacer';
import { PacerModule, SHOPEE_PACER } from '../../common/shopee/pacer.module';
import { ConnectedShopQuery } from '../shopee.connection/application/connected-shop.query';
import { ShopeeShopGateway } from '../shopee.connection/application/shopee-shop.gateway';
import { ShopeeConnectionModule } from '../shopee.connection/shopee-connection.module';
import { CatalogAccess } from './application/catalog-access';
import { GetProductUseCase } from './application/use-cases/get-product.use-case';
import { GetSyncStatusUseCase } from './application/use-cases/get-sync-status.use-case';
import { ListProductsUseCase } from './application/use-cases/list-products.use-case';
import { GetCostUseCase } from './application/use-cases/get-cost.use-case';
import { ListMissingCostsUseCase } from './application/use-cases/list-missing-costs.use-case';
import { ListProductCostsUseCase } from './application/use-cases/list-product-costs.use-case';
import { SaveCostUseCase } from './application/use-cases/save-cost.use-case';
import { SyncCatalogUseCase } from './application/use-cases/sync-catalog.use-case';
import {
  CATALOG_REPOSITORY,
  type CatalogRepository,
} from './domain/catalog.repository';
import { CATALOG_SOURCE, type CatalogSource } from './domain/catalog.source';
import { CatalogPrismaRepository } from './infra/persistence/catalog.prisma.repository';
import { ShopeeCatalogApi } from './infra/shopee/shopee.catalog-api';
import { CatalogController } from './interface/catalog.controller';
import { ReadCatalogUseCase } from './application/use-cases/read-catalog.use-case';

@Module({
  imports: [ShopeeConnectionModule, PacerModule],
  controllers: [CatalogController],
  providers: [
    {
      provide: CATALOG_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) =>
        new CatalogPrismaRepository(prisma),
    },
    {
      provide: CATALOG_SOURCE,
      inject: [ShopeeShopGateway, SHOPEE_PACER],
      useFactory: (gateway: ShopeeShopGateway, pacer: Pacer) =>
        new ShopeeCatalogApi(gateway, pacer, sleep),
    },
    {
      provide: CatalogAccess,
      inject: [ConnectedShopQuery],
      useFactory: (shops: ConnectedShopQuery) => new CatalogAccess(shops),
    },
    {
      provide: SyncCatalogUseCase,
      inject: [CATALOG_REPOSITORY, CATALOG_SOURCE],
      useFactory: (catalog: CatalogRepository, source: CatalogSource) =>
        new SyncCatalogUseCase(catalog, source),
    },
    {
      provide: GetSyncStatusUseCase,
      inject: [CATALOG_REPOSITORY, CatalogAccess],
      useFactory: (catalog: CatalogRepository, access: CatalogAccess) =>
        new GetSyncStatusUseCase(catalog, access),
    },
    {
      provide: ListProductsUseCase,
      inject: [CATALOG_REPOSITORY, CatalogAccess],
      useFactory: (catalog: CatalogRepository, access: CatalogAccess) =>
        new ListProductsUseCase(catalog, access),
    },
    {
      provide: SaveCostUseCase,
      inject: [CATALOG_REPOSITORY, CatalogAccess],
      useFactory: (catalog: CatalogRepository, access: CatalogAccess) =>
        new SaveCostUseCase(catalog, access),
    },
    {
      provide: GetCostUseCase,
      inject: [CATALOG_REPOSITORY, CatalogAccess],
      useFactory: (catalog: CatalogRepository, access: CatalogAccess) =>
        new GetCostUseCase(catalog, access),
    },
    {
      provide: ListProductCostsUseCase,
      inject: [CATALOG_REPOSITORY, CatalogAccess],
      useFactory: (catalog: CatalogRepository, access: CatalogAccess) =>
        new ListProductCostsUseCase(catalog, access),
    },
    {
      provide: ListMissingCostsUseCase,
      inject: [CATALOG_REPOSITORY, CatalogAccess],
      useFactory: (catalog: CatalogRepository, access: CatalogAccess) =>
        new ListMissingCostsUseCase(catalog, access),
    },
    {
      provide: GetProductUseCase,
      inject: [CATALOG_REPOSITORY, CatalogAccess],
      useFactory: (catalog: CatalogRepository, access: CatalogAccess) =>
        new GetProductUseCase(catalog, access),
    },
    {
      provide: ReadCatalogUseCase,
      inject: [CATALOG_REPOSITORY, CatalogAccess],
      useFactory: (catalog: CatalogRepository, access: CatalogAccess) =>
        new ReadCatalogUseCase(catalog, access),
    },
  ],
  exports: [ReadCatalogUseCase],
})
export class CatalogModule {}
