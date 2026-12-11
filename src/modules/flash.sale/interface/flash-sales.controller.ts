import { Controller, Get, UseGuards } from '@nestjs/common';
import { CurrentUserId } from '../../../common/auth/current-user.decorator';
import { ShopeeAuthGuard } from '../../shopee.connection/interface/shopee-auth.guard';
import { GetCurrentFlashSaleUseCase } from '../application/use-cases/get-current-flash-sale.use-case';

@Controller('flash-sales')
export class FlashSalesController {
  constructor(private readonly getCurrent: GetCurrentFlashSaleUseCase) {}

  @UseGuards(ShopeeAuthGuard)
  @Get('current')
  current(@CurrentUserId() userId: string) {
    return this.getCurrent.execute(userId);
  }
}
