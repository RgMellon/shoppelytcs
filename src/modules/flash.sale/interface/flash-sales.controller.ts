import { Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { CurrentUserId } from '../../../common/auth/current-user.decorator';
import { ShopeeAuthGuard } from '../../shopee.connection/interface/shopee-auth.guard';
import { GetCurrentFlashSaleUseCase } from '../application/use-cases/get-current-flash-sale.use-case';
import { RepeatFlashSaleUseCase } from '../application/use-cases/repeat-flash-sale.use-case';
import { CurrentFlashSaleDto, FlashSaleRunDto } from './dto/flash-sale.dto';

@Controller('flash-sales')
export class FlashSalesController {
  constructor(
    private readonly getCurrent: GetCurrentFlashSaleUseCase,
    private readonly repeatSale: RepeatFlashSaleUseCase,
  ) {}

  @UseGuards(ShopeeAuthGuard)
  @Get('current')
  async current(@CurrentUserId() userId: string) {
    return CurrentFlashSaleDto.from(await this.getCurrent.execute(userId));
  }

  @UseGuards(ShopeeAuthGuard)
  @Post('repeat')
  @HttpCode(200)
  async repeat(@CurrentUserId() userId: string) {
    return FlashSaleRunDto.from((await this.repeatSale.execute(userId))!);
  }
}
