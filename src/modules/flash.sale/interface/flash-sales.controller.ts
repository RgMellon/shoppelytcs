import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { CurrentUserId } from '../../../common/auth/current-user.decorator';
import { ShopeeAuthGuard } from '../../shopee.connection/interface/shopee-auth.guard';
import { GetCurrentFlashSaleUseCase } from '../application/use-cases/get-current-flash-sale.use-case';
import { RepeatFlashSaleUseCase } from '../application/use-cases/repeat-flash-sale.use-case';
import { SetFlashSaleAutomationUseCase } from '../application/use-cases/set-flash-sale-automation.use-case';
import { SetAutomationDto } from './dto/set-automation.dto';
import { CurrentFlashSaleDto, FlashSaleRunDto } from './dto/flash-sale.dto';

@Controller('flash-sales')
export class FlashSalesController {
  constructor(
    private readonly getCurrent: GetCurrentFlashSaleUseCase,
    private readonly repeatSale: RepeatFlashSaleUseCase,
    private readonly setAutomation: SetFlashSaleAutomationUseCase,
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

  @UseGuards(ShopeeAuthGuard)
  @Put('automation')
  automation(@CurrentUserId() userId: string, @Body() body: SetAutomationDto) {
    return this.setAutomation.execute(userId, body.enabled);
  }
}
