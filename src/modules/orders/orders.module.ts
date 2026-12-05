import { Logger, Module } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { type Pacer, sleep } from '../../common/shopee/pacer';
import { PacerModule, SHOPEE_PACER } from '../../common/shopee/pacer.module';
import { ConnectedShopQuery } from '../shopee.connection/application/connected-shop.query';
import { ShopeeShopGateway } from '../shopee.connection/application/shopee-shop.gateway';
import { ShopeeConnectionModule } from '../shopee.connection/shopee-connection.module';
import { OrderAccess } from './application/order-access';
import { GetOrderUseCase } from './application/use-cases/get-order.use-case';
import { ListOrdersUseCase } from './application/use-cases/list-orders.use-case';
import { ListSyncLogsUseCase } from './application/use-cases/list-sync-logs.use-case';
import { SummarizeSalesUseCase } from './application/use-cases/summarize-sales.use-case';
import { SyncDueOrdersUseCase } from './application/use-cases/sync-due-orders.use-case';
import { SyncOrdersUseCase } from './application/use-cases/sync-orders.use-case';
import {
  ORDER_REPOSITORY,
  type OrderRepository,
} from './domain/order.repository';
import { ORDER_SOURCE, type OrderSource } from './domain/order.source';
import { OrderPrismaRepository } from './infra/persistence/order.prisma.repository';
import { DailySyncScheduler } from './infra/scheduling/daily-sync.scheduler';
import { ShopeeOrderApi } from './infra/shopee/shopee.order-api';
import { OrdersController } from './interface/orders.controller';
import { ReadSalesUseCase } from './application/use-cases/read-sales.use-case';

@Module({
  imports: [ShopeeConnectionModule, PacerModule],
  controllers: [OrdersController],
  providers: [
    DailySyncScheduler,
    {
      provide: SyncDueOrdersUseCase,
      inject: [ConnectedShopQuery, SyncOrdersUseCase],
      useFactory: (shops: ConnectedShopQuery, sync: SyncOrdersUseCase) => {
        const logger = new Logger(SyncDueOrdersUseCase.name);
        return new SyncDueOrdersUseCase(shops, sync, (userId, error) =>
          logger.warn(
            `Order sync skipped for user ${userId}: ${String(error)}`,
          ),
        );
      },
    },
    {
      provide: ORDER_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new OrderPrismaRepository(prisma),
    },
    {
      provide: ORDER_SOURCE,
      inject: [ShopeeShopGateway, SHOPEE_PACER],
      useFactory: (gateway: ShopeeShopGateway, pacer: Pacer) =>
        new ShopeeOrderApi(gateway, pacer, sleep),
    },
    {
      provide: OrderAccess,
      inject: [ConnectedShopQuery],
      useFactory: (shops: ConnectedShopQuery) => new OrderAccess(shops),
    },
    {
      provide: SyncOrdersUseCase,
      inject: [ORDER_REPOSITORY, ORDER_SOURCE],
      useFactory: (orders: OrderRepository, source: OrderSource) =>
        new SyncOrdersUseCase(orders, source),
    },
    {
      provide: ListSyncLogsUseCase,
      inject: [ORDER_REPOSITORY, OrderAccess],
      useFactory: (orders: OrderRepository, access: OrderAccess) =>
        new ListSyncLogsUseCase(orders, access),
    },
    {
      provide: ListOrdersUseCase,
      inject: [ORDER_REPOSITORY, OrderAccess],
      useFactory: (orders: OrderRepository, access: OrderAccess) =>
        new ListOrdersUseCase(orders, access),
    },
    {
      provide: SummarizeSalesUseCase,
      inject: [ORDER_REPOSITORY, OrderAccess],
      useFactory: (orders: OrderRepository, access: OrderAccess) =>
        new SummarizeSalesUseCase(orders, access),
    },
    {
      provide: GetOrderUseCase,
      inject: [ORDER_REPOSITORY, OrderAccess],
      useFactory: (orders: OrderRepository, access: OrderAccess) =>
        new GetOrderUseCase(orders, access),
    },
    {
      provide: ReadSalesUseCase,
      inject: [ORDER_REPOSITORY, OrderAccess],
      useFactory: (orders: OrderRepository, access: OrderAccess) =>
        new ReadSalesUseCase(orders, access),
    },
  ],
  exports: [ReadSalesUseCase],
})
export class OrdersModule {}
