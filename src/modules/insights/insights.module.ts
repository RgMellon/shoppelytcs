import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ReadProductFiguresUseCase } from '../profitability/application/use-cases/read-product-figures.use-case';
import { ProfitabilityModule } from '../profitability/profitability.module';
import { AskProductQuestionUseCase } from './application/use-cases/ask-product-question.use-case';
import { CHAT_MODEL, type ChatModel } from './domain/chat-model';
import {
  PRODUCT_FIGURES,
  type ProductFiguresReader,
} from './domain/product-figures';
import { GeminiChatModel } from './infra/gemini/gemini.chat-model';
import { ProfitabilityProductFiguresReader } from './infra/sources/profitability.product-figures.reader';
import { InsightsController } from './interface/insights.controller';

@Module({
  imports: [ProfitabilityModule],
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
      provide: PRODUCT_FIGURES,
      inject: [ReadProductFiguresUseCase],
      useFactory: (figures: ReadProductFiguresUseCase) =>
        new ProfitabilityProductFiguresReader(figures),
    },
    {
      provide: AskProductQuestionUseCase,
      inject: [CHAT_MODEL, PRODUCT_FIGURES],
      useFactory: (model: ChatModel, products: ProductFiguresReader) =>
        new AskProductQuestionUseCase(model, products),
    },
  ],
})
export class InsightsModule {}
