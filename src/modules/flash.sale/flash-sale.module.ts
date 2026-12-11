import { Module } from '@nestjs/common';
import { type Pacer, sleep } from '../../common/shopee/pacer';
import { PacerModule, SHOPEE_PACER } from '../../common/shopee/pacer.module';
import { ShopeeShopGateway } from '../shopee.connection/application/shopee-shop.gateway';
import { ShopeeConnectionModule } from '../shopee.connection/shopee-connection.module';
import { GetCurrentFlashSaleUseCase } from './application/use-cases/get-current-flash-sale.use-case';
import {
  FLASH_SALE_SOURCE,
  type FlashSaleSource,
} from './domain/flash-sale.source';
import { ShopeeFlashSaleApi } from './infra/shopee/shopee.flash-sale-api';
import { FlashSalesController } from './interface/flash-sales.controller';

@Module({
  imports: [ShopeeConnectionModule, PacerModule],
  controllers: [FlashSalesController],
  providers: [
    {
      provide: FLASH_SALE_SOURCE,
      inject: [ShopeeShopGateway, SHOPEE_PACER],
      useFactory: (gateway: ShopeeShopGateway, pacer: Pacer) =>
        new ShopeeFlashSaleApi(gateway, pacer, sleep),
    },
    {
      provide: GetCurrentFlashSaleUseCase,
      inject: [FLASH_SALE_SOURCE],
      useFactory: (source: FlashSaleSource) =>
        new GetCurrentFlashSaleUseCase(source),
    },
  ],
})
export class FlashSaleModule {}
