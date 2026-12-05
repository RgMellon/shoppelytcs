import { Controller, Get, Param, Query } from '@nestjs/common';
import { CurrentUserId } from '../../../common/auth/current-user.decorator';
import { ItemIdPipe } from '../../catalog/interface/pipes/shopee-id.pipe';
import { GetProductProfitUseCase } from '../application/use-cases/get-product-profit.use-case';
import { ListProductProfitsUseCase } from '../application/use-cases/list-product-profits.use-case';
import { ListProfitabilityDto } from './dto/list-profitability.dto';
import { PeriodQueryDto } from './dto/period-query.dto';

@Controller('profitability')
export class ProfitabilityController {
  constructor(
    private readonly getProductProfit: GetProductProfitUseCase,
    private readonly listProductProfits: ListProductProfitsUseCase,
  ) {}

  @Get('products')
  products(
    @CurrentUserId() userId: string,
    @Query() query: ListProfitabilityDto,
  ) {
    return this.listProductProfits.execute(userId, query);
  }

  @Get('products/:itemId')
  product(
    @CurrentUserId() userId: string,
    @Param('itemId', ItemIdPipe) itemId: string,
    @Query() query: PeriodQueryDto,
  ) {
    return this.getProductProfit.execute(userId, itemId, query.period);
  }
}
