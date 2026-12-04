import {
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUserId } from '../../../common/auth/current-user.decorator';
import { ShopeeAuthGuard } from '../../shopee.connection/interface/shopee-auth.guard';
import { GetProductUseCase } from '../application/use-cases/get-product.use-case';
import { GetSyncStatusUseCase } from '../application/use-cases/get-sync-status.use-case';
import { SyncCatalogUseCase } from '../application/use-cases/sync-catalog.use-case';
import { ProductDto } from './dto/product.dto';
import { SyncStatusDto } from './dto/sync-status.dto';
import { ItemIdPipe } from './pipes/shopee-id.pipe';

@Controller('catalog')
export class CatalogController {
  constructor(
    private readonly syncCatalog: SyncCatalogUseCase,
    private readonly getProduct: GetProductUseCase,
    private readonly getSyncStatus: GetSyncStatusUseCase,
  ) {}

  @UseGuards(ShopeeAuthGuard)
  @Post('sync')
  @HttpCode(200)
  sync(@CurrentUserId() userId: string) {
    return this.syncCatalog.execute(userId);
  }

  @Get('sync/status')
  async syncStatus(@CurrentUserId() userId: string): Promise<SyncStatusDto> {
    return SyncStatusDto.from(await this.getSyncStatus.execute(userId));
  }

  @Get('products/:itemId')
  async product(
    @CurrentUserId() userId: string,
    @Param('itemId', ItemIdPipe) itemId: string,
  ): Promise<ProductDto> {
    return ProductDto.from(await this.getProduct.execute(userId, itemId));
  }
}
