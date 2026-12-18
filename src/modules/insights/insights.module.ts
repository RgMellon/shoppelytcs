import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type Pacer, sleep } from '../../common/shopee/pacer';
import { PacerModule, SHOPEE_PACER } from '../../common/shopee/pacer.module';
import { ReadCatalogUseCase } from '../catalog/application/use-cases/read-catalog.use-case';
import { CatalogModule } from '../catalog/catalog.module';
import { ReadProductFiguresUseCase } from '../profitability/application/use-cases/read-product-figures.use-case';
import { ProfitabilityModule } from '../profitability/profitability.module';
import { ShopeeShopGateway } from '../shopee.connection/application/shopee-shop.gateway';
import { ShopeeConnectionModule } from '../shopee.connection/shopee-connection.module';
import { AskProductQuestionUseCase } from './application/use-cases/ask-product-question.use-case';
import { DiagnoseListingUseCase } from './application/use-cases/diagnose-listing.use-case';
import { PrepareNewListingDraftUseCase } from './application/use-cases/prepare-new-listing-draft.use-case';
import { SuggestListingImprovementsUseCase } from './application/use-cases/suggest-listing-improvements.use-case';
import { CHAT_MODEL, type ChatModel } from './domain/chat-model';
import { LISTING_SOURCE, type ListingSource } from './domain/listing-diagnosis';
import {
  SUGGESTION_MODEL,
  type SuggestionModel,
} from './domain/listing-suggestions';
import { DRAFT_MODEL, type DraftModel } from './domain/new-listing-draft';
import { PRODUCT_CATALOG, type ProductCatalog } from './domain/product-catalog';
import {
  PRODUCT_FIGURES,
  type ProductFiguresReader,
} from './domain/product-figures';
import { GeminiChatModel } from './infra/gemini/gemini.chat-model';
import { GeminiDraftModel } from './infra/gemini/gemini.draft-model';
import { GeminiSuggestionModel } from './infra/gemini/gemini.suggestion-model';
import { CatalogProductCatalog } from './infra/sources/catalog.product-catalog';
import { ShopeeListingSource } from './infra/sources/shopee.listing-source';
import { ProfitabilityProductFiguresReader } from './infra/sources/profitability.product-figures.reader';
import { InsightsController } from './interface/insights.controller';

@Module({
  imports: [
    ProfitabilityModule,
    CatalogModule,
    ShopeeConnectionModule,
    PacerModule,
  ],
  controllers: [InsightsController],
  providers: [
    {
      provide: CHAT_MODEL,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new GeminiChatModel(
          () => config.get<string>('GEMINI_API_KEY'),
          () => config.get<string>('GEMINI_MODEL'),
        ),
    },
    {
      provide: SUGGESTION_MODEL,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new GeminiSuggestionModel(
          () => config.get<string>('GEMINI_API_KEY'),
          () => config.get<string>('GEMINI_MODEL'),
        ),
    },
    {
      provide: DRAFT_MODEL,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new GeminiDraftModel(
          () => config.get<string>('GEMINI_API_KEY'),
          () => config.get<string>('GEMINI_MODEL'),
        ),
    },
    {
      provide: PrepareNewListingDraftUseCase,
      inject: [DRAFT_MODEL],
      useFactory: (model: DraftModel) =>
        new PrepareNewListingDraftUseCase(model),
    },
    {
      provide: PRODUCT_FIGURES,
      inject: [ReadProductFiguresUseCase],
      useFactory: (figures: ReadProductFiguresUseCase) =>
        new ProfitabilityProductFiguresReader(figures),
    },
    {
      provide: PRODUCT_CATALOG,
      inject: [ReadCatalogUseCase],
      useFactory: (catalog: ReadCatalogUseCase) =>
        new CatalogProductCatalog(catalog),
    },
    {
      provide: AskProductQuestionUseCase,
      inject: [CHAT_MODEL, PRODUCT_FIGURES, PRODUCT_CATALOG],
      useFactory: (
        model: ChatModel,
        products: ProductFiguresReader,
        catalog: ProductCatalog,
      ) => new AskProductQuestionUseCase(model, products, catalog),
    },
    {
      provide: LISTING_SOURCE,
      inject: [ShopeeShopGateway, SHOPEE_PACER],
      useFactory: (gateway: ShopeeShopGateway, pacer: Pacer) =>
        new ShopeeListingSource(gateway, pacer, sleep),
    },
    {
      provide: DiagnoseListingUseCase,
      inject: [LISTING_SOURCE, PRODUCT_CATALOG, PRODUCT_FIGURES],
      useFactory: (
        listings: ListingSource,
        catalog: ProductCatalog,
        figures: ProductFiguresReader,
      ) => new DiagnoseListingUseCase(listings, catalog, figures),
    },
    {
      provide: SuggestListingImprovementsUseCase,
      inject: [LISTING_SOURCE, SUGGESTION_MODEL],
      useFactory: (listings: ListingSource, model: SuggestionModel) =>
        new SuggestListingImprovementsUseCase(listings, model),
    },
  ],
})
export class InsightsModule {}
