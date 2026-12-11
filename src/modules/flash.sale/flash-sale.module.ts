import { Logger, Module } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SyncGuard } from '../../common/sync/sync-guard';
import { type Pacer, sleep } from '../../common/shopee/pacer';
import { PacerModule, SHOPEE_PACER } from '../../common/shopee/pacer.module';
import { ShopeeShopGateway } from '../shopee.connection/application/shopee-shop.gateway';
import { ShopeeConnectionModule } from '../shopee.connection/shopee-connection.module';
import { GetCurrentFlashSaleUseCase } from './application/use-cases/get-current-flash-sale.use-case';
import { RunDueFlashSalesUseCase } from './application/use-cases/run-due-flash-sales.use-case';
import { SetFlashSaleAutomationUseCase } from './application/use-cases/set-flash-sale-automation.use-case';
import { RepeatFlashSaleUseCase } from './application/use-cases/repeat-flash-sale.use-case';
import {
  FLASH_SALE_REPOSITORY,
  type FlashSaleRepository,
} from './domain/flash-sale.repository';
import {
  FLASH_SALE_SOURCE,
  type FlashSaleSource,
} from './domain/flash-sale.source';
import { FlashSalePrismaRepository } from './infra/persistence/flash-sale.prisma.repository';
import { FlashSaleScheduler } from './infra/scheduling/flash-sale.scheduler';
import { ShopeeFlashSaleApi } from './infra/shopee/shopee.flash-sale-api';
import { FlashSalesController } from './interface/flash-sales.controller';

@Module({
  imports: [ShopeeConnectionModule, PacerModule],
  controllers: [FlashSalesController],
  providers: [
    FlashSaleScheduler,
    {
      provide: SetFlashSaleAutomationUseCase,
      inject: [FLASH_SALE_REPOSITORY],
      useFactory: (runs: FlashSaleRepository) =>
        new SetFlashSaleAutomationUseCase(runs),
    },
    {
      provide: RunDueFlashSalesUseCase,
      inject: [FLASH_SALE_REPOSITORY, RepeatFlashSaleUseCase],
      useFactory: (runs: FlashSaleRepository, repeat: RepeatFlashSaleUseCase) =>
        new RunDueFlashSalesUseCase(runs, repeat),
    },
    {
      provide: FLASH_SALE_SOURCE,
      inject: [ShopeeShopGateway, SHOPEE_PACER],
      useFactory: (gateway: ShopeeShopGateway, pacer: Pacer) =>
        new ShopeeFlashSaleApi(gateway, pacer, sleep),
    },
    {
      provide: GetCurrentFlashSaleUseCase,
      inject: [FLASH_SALE_SOURCE, FLASH_SALE_REPOSITORY],
      useFactory: (source: FlashSaleSource, runs: FlashSaleRepository) =>
        new GetCurrentFlashSaleUseCase(source, runs),
    },
    {
      provide: FLASH_SALE_REPOSITORY,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) =>
        new FlashSalePrismaRepository(prisma),
    },
    {
      provide: RepeatFlashSaleUseCase,
      inject: [FLASH_SALE_SOURCE, FLASH_SALE_REPOSITORY],
      useFactory: (source: FlashSaleSource, runs: FlashSaleRepository) => {
        const logger = new Logger(RepeatFlashSaleUseCase.name);
        return new RepeatFlashSaleUseCase(
          source,
          runs,
          new SyncGuard(),
          (userId, day, code) =>
            logger.warn(
              `Flash sale for ${day} not created for user ${userId}: ${code}`,
            ),
        );
      },
    },
  ],
})
export class FlashSaleModule {}
