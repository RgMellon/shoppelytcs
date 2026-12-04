import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUserId } from '../../../common/auth/current-user.decorator';
import { ShopeeAuthGuard } from '../../shopee.connection/interface/shopee-auth.guard';
import { GetOrderUseCase } from '../application/use-cases/get-order.use-case';
import { SyncOrdersUseCase } from '../application/use-cases/sync-orders.use-case';
import { OrderDto } from './dto/order.dto';
import { SyncLogDto } from './dto/sync-log.dto';
import { SyncOrdersDto } from './dto/sync-orders.dto';
import { OrderSnPipe } from './pipes/order-sn.pipe';

@Controller('orders')
export class OrdersController {
  constructor(
    private readonly syncOrders: SyncOrdersUseCase,
    private readonly getOrder: GetOrderUseCase,
  ) {}

  @UseGuards(ShopeeAuthGuard)
  @Post('sync')
  @HttpCode(200)
  async sync(
    @CurrentUserId() userId: string,
    @Body() body: SyncOrdersDto,
  ): Promise<SyncLogDto> {
    return SyncLogDto.from(await this.syncOrders.execute(userId, body.days));
  }

  @Get(':orderSn')
  async order(
    @CurrentUserId() userId: string,
    @Param('orderSn', OrderSnPipe) orderSn: string,
  ): Promise<OrderDto> {
    return OrderDto.from(await this.getOrder.execute(userId, orderSn));
  }
}
