import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUserId } from '../../../common/auth/current-user.decorator';
import { PaginationDto } from '../../../common/http/pagination.dto';
import { ShopeeAuthGuard } from '../../shopee.connection/interface/shopee-auth.guard';
import { GetOrderUseCase } from '../application/use-cases/get-order.use-case';
import { ListOrdersUseCase } from '../application/use-cases/list-orders.use-case';
import { ListSyncLogsUseCase } from '../application/use-cases/list-sync-logs.use-case';
import { SummarizeSalesUseCase } from '../application/use-cases/summarize-sales.use-case';
import { ListOrdersDto } from './dto/list-orders.dto';
import { OrderListItemDto } from './dto/order-list-item.dto';
import { SummaryQueryDto } from './dto/summary.dto';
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
    private readonly listSyncLogs: ListSyncLogsUseCase,
    private readonly listOrders: ListOrdersUseCase,
    private readonly summarizeSales: SummarizeSalesUseCase,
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

  @Get('sync/logs')
  async syncLogs(
    @CurrentUserId() userId: string,
    @Query() query: PaginationDto,
  ) {
    const page = await this.listSyncLogs.execute(userId, query);
    return { ...page, items: page.items.map((log) => SyncLogDto.from(log)) };
  }

  @Get()
  async orders(@CurrentUserId() userId: string, @Query() query: ListOrdersDto) {
    const page = await this.listOrders.execute(userId, query);
    return {
      ...page,
      items: page.items.map((order) => OrderListItemDto.from(order)),
    };
  }

  @Get('summary')
  summary(@CurrentUserId() userId: string, @Query() query: SummaryQueryDto) {
    return this.summarizeSales.execute(userId, query.period);
  }

  @Get(':orderSn')
  async order(
    @CurrentUserId() userId: string,
    @Param('orderSn', OrderSnPipe) orderSn: string,
  ): Promise<OrderDto> {
    return OrderDto.from(await this.getOrder.execute(userId, orderSn));
  }
}
