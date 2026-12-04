import { Module } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { type Pacer, sleep } from '../../common/shopee/pacer';
import { PacerModule, SHOPEE_PACER } from '../../common/shopee/pacer.module';
import { ConnectedShopQuery } from '../shopee.connection/application/connected-shop.query';
import { ShopeeShopGateway } from '../shopee.connection/application/shopee-shop.gateway';
import { ShopeeConnectionModule } from '../shopee.connection/shopee-connection.module';
import { OrderAccess } from './application/order-access';
import { GetOrderUseCase } from './application/use-cases/get-order.use-case';
import { ListSyncLogsUseCase } from './application/use-cases/list-sync-logs.use-case';
import { SyncOrdersUseCase } from './application/use-cases/sync-orders.use-case';
import {
  ORDER_REPOSITORY,
  type OrderRepository,
} from './domain/order.repository';
import { ORDER_SOURCE, type OrderSource } from './domain/order.source';
import { OrderPrismaRepository } from './infra/persistence/order.prisma.repository';
import { ShopeeOrderApi } from './infra/shopee/shopee.order-api';
import { OrdersController } from './interface/orders.controller';

@Module({
  imports: [ShopeeConnectionModule, PacerModule],
  controllers: [OrdersController],
  providers: [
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
      provide: GetOrderUseCase,
      inject: [ORDER_REPOSITORY, OrderAccess],
      useFactory: (orders: OrderRepository, access: OrderAccess) =>
        new GetOrderUseCase(orders, access),
    },
  ],
})
export class OrdersModule {}
