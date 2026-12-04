import {
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUserId } from '../../../common/auth/current-user.decorator';
import { ConnectShopUseCase } from '../application/use-cases/connect-shop.use-case';
import { GetAuthorizationUrlUseCase } from '../application/use-cases/get-authorization-url.use-case';
import { GetConnectionStatusUseCase } from '../application/use-cases/get-connection-status.use-case';
import { RefreshCredentialUseCase } from '../application/use-cases/refresh-credential.use-case';
import { CallbackDto } from './dto/callback.dto';
import { ConnectionStatusDto } from './dto/connection-status.dto';
import { UserThrottlerGuard } from './user-throttler.guard';

@Controller('auth/shopee')
export class ShopeeConnectionController {
  constructor(
    private readonly getAuthorizationUrl: GetAuthorizationUrlUseCase,
    private readonly connectShop: ConnectShopUseCase,
    private readonly getStatus: GetConnectionStatusUseCase,
    private readonly refreshCredential: RefreshCredentialUseCase,
  ) {}

  @Get()
  async authorizationUrl(@CurrentUserId() userId: string) {
    return { url: await this.getAuthorizationUrl.execute(userId) };
  }

  @Get('callback')
  async callback(
    @CurrentUserId() userId: string,
    @Query() query: CallbackDto,
  ): Promise<ConnectionStatusDto> {
    return ConnectionStatusDto.from(
      await this.connectShop.execute({
        userId,
        code: query.code,
        shopId: query.shop_id,
        state: query.state,
        mainAccountId: query.main_account_id,
      }),
    );
  }

  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  async refresh(@CurrentUserId() userId: string): Promise<ConnectionStatusDto> {
    return ConnectionStatusDto.from(
      await this.refreshCredential.execute(userId),
    );
  }

  @Get('status')
  async status(@CurrentUserId() userId: string): Promise<ConnectionStatusDto> {
    return ConnectionStatusDto.from(await this.getStatus.execute(userId));
  }
}
