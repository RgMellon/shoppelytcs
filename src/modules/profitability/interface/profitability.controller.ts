import { Controller, Get, Param, Query } from '@nestjs/common';
import { CurrentUserId } from '../../../common/auth/current-user.decorator';
import { ItemIdPipe } from '../../catalog/interface/pipes/shopee-id.pipe';
import { GetProductProfitUseCase } from '../application/use-cases/get-product-profit.use-case';
import { PeriodQueryDto } from './dto/period-query.dto';

@Controller('profitability')
export class ProfitabilityController {
  constructor(private readonly getProductProfit: GetProductProfitUseCase) {}

  @Get('products/:itemId')
  product(
    @CurrentUserId() userId: string,
    @Param('itemId', ItemIdPipe) itemId: string,
    @Query() query: PeriodQueryDto,
  ) {
    return this.getProductProfit.execute(userId, itemId, query.period);
  }
}
