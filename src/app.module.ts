import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { validateEnv } from './common/config/env';
import { PrismaModule } from './common/prisma/prisma.module';
import { AdsModule } from './modules/ads/ads.module';
import { AuthModule } from './modules/auth/auth.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { FlashSaleModule } from './modules/flash.sale/flash-sale.module';
import { InsightsModule } from './modules/insights/insights.module';
import { OrdersModule } from './modules/orders/orders.module';
import { ProfitabilityModule } from './modules/profitability/profitability.module';
import { ShopeeConnectionModule } from './modules/shopee.connection/shopee-connection.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 10 }]),
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthModule,
    ShopeeConnectionModule,
    CatalogModule,
    OrdersModule,
    AdsModule,
    ProfitabilityModule,
    InsightsModule,
    FlashSaleModule,
  ],
})
export class AppModule {}
