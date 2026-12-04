import {
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
  Query,
  Body,
  Put,
} from '@nestjs/common';
import { CurrentUserId } from '../../../common/auth/current-user.decorator';
import { ShopeeAuthGuard } from '../../shopee.connection/interface/shopee-auth.guard';
import { ListProductsUseCase } from '../application/use-cases/list-products.use-case';
import { GetCostUseCase } from '../application/use-cases/get-cost.use-case';
import { ListMissingCostsUseCase } from '../application/use-cases/list-missing-costs.use-case';
import { ListProductCostsUseCase } from '../application/use-cases/list-product-costs.use-case';
import { SaveCostUseCase } from '../application/use-cases/save-cost.use-case';
import { GetProductUseCase } from '../application/use-cases/get-product.use-case';
import { GetSyncStatusUseCase } from '../application/use-cases/get-sync-status.use-case';
import { SyncCatalogUseCase } from '../application/use-cases/sync-catalog.use-case';
import { type CostDto, strictCostPipe } from './dto/cost.dto';
import { ListProductsDto } from './dto/list-products.dto';
import { PaginationDto } from '../../../common/http/pagination.dto';
import { ProductDto } from './dto/product.dto';
import { SyncStatusDto } from './dto/sync-status.dto';
import { ItemIdPipe, ModelIdPipe } from './pipes/shopee-id.pipe';

@Controller('catalog')
export class CatalogController {
  constructor(
    private readonly syncCatalog: SyncCatalogUseCase,
    private readonly getProduct: GetProductUseCase,
    private readonly saveCost: SaveCostUseCase,
    private readonly getCost: GetCostUseCase,
    private readonly listProductCosts: ListProductCostsUseCase,
    private readonly listMissingCosts: ListMissingCostsUseCase,
    private readonly listProducts: ListProductsUseCase,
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

  @Get('products')
  products(@CurrentUserId() userId: string, @Query() query: ListProductsDto) {
    return this.listProducts.execute(userId, query);
  }

  @Get('products/missing-costs')
  missingCosts(@CurrentUserId() userId: string, @Query() query: PaginationDto) {
    return this.listMissingCosts.execute(userId, query);
  }

  @Get('products/:itemId')
  async product(
    @CurrentUserId() userId: string,
    @Param('itemId', ItemIdPipe) itemId: string,
  ): Promise<ProductDto> {
    return ProductDto.from(await this.getProduct.execute(userId, itemId));
  }

  @Get('products/:itemId/costs')
  productCosts(
    @CurrentUserId() userId: string,
    @Param('itemId', ItemIdPipe) itemId: string,
  ) {
    return this.listProductCosts.execute(userId, itemId);
  }

  @Get('products/:itemId/variants/:modelId/cost')
  cost(
    @CurrentUserId() userId: string,
    @Param('itemId', ItemIdPipe) itemId: string,
    @Param('modelId', ModelIdPipe) modelId: string,
  ) {
    return this.getCost.execute(userId, itemId, modelId);
  }

  @Put('products/:itemId/variants/:modelId/cost')
  putCost(
    @CurrentUserId() userId: string,
    @Param('itemId', ItemIdPipe) itemId: string,
    @Param('modelId', ModelIdPipe) modelId: string,
    @Body(strictCostPipe) body: object,
  ) {
    return this.saveCost.execute({
      ...(body as CostDto),
      userId,
      itemId,
      modelId,
    });
  }
}
