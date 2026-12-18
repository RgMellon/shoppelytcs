import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUserId } from '../../../common/auth/current-user.decorator';
import { ItemIdPipe } from '../../catalog/interface/pipes/shopee-id.pipe';
import { AskProductQuestionUseCase } from '../application/use-cases/ask-product-question.use-case';
import { DiagnoseListingUseCase } from '../application/use-cases/diagnose-listing.use-case';
import { PrepareNewListingDraftUseCase } from '../application/use-cases/prepare-new-listing-draft.use-case';
import { SuggestListingImprovementsUseCase } from '../application/use-cases/suggest-listing-improvements.use-case';
import { AskAnyQuestionDto } from './dto/ask-any-question.dto';
import { AskQuestionDto } from './dto/ask-question.dto';
import { NewListingDraftDto } from './dto/new-listing-draft.dto';
import { InsightsThrottlerGuard } from './insights-throttler.guard';

@Controller('insights')
@UseGuards(InsightsThrottlerGuard)
@Throttle({ default: { limit: 10, ttl: 60_000 } })
export class InsightsController {
  constructor(
    private readonly askProductQuestion: AskProductQuestionUseCase,
    private readonly diagnoseListing: DiagnoseListingUseCase,
    private readonly suggestListingImprovements: SuggestListingImprovementsUseCase,
    private readonly prepareNewListingDraft: PrepareNewListingDraftUseCase,
  ) {}

  @Get('products/:itemId/diagnosis')
  diagnose(
    @CurrentUserId() userId: string,
    @Param('itemId', ItemIdPipe) itemId: string,
  ) {
    return this.diagnoseListing.execute(userId, itemId);
  }

  @Post('products/:itemId/diagnosis/suggestions')
  @HttpCode(200)
  suggest(
    @CurrentUserId() userId: string,
    @Param('itemId', ItemIdPipe) itemId: string,
  ) {
    return this.suggestListingImprovements.execute(userId, itemId);
  }

  @Post('new-listing-draft')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  newListingDraft(@Body() body: NewListingDraftDto) {
    return this.prepareNewListingDraft.execute(body.description);
  }

  @Post('products/:itemId/questions')
  @HttpCode(200)
  ask(
    @CurrentUserId() userId: string,
    @Param('itemId', ItemIdPipe) itemId: string,
    @Body() body: AskQuestionDto,
  ) {
    return this.askProductQuestion.execute(userId, itemId, body);
  }

  @Post('questions')
  @HttpCode(200)
  askAny(@CurrentUserId() userId: string, @Body() body: AskAnyQuestionDto) {
    const { itemId, ...question } = body;
    return this.askProductQuestion.execute(
      userId,
      itemId === undefined ? undefined : new ItemIdPipe().transform(itemId),
      question,
      true,
    );
  }
}
