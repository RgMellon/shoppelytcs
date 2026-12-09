import {
  Body,
  Controller,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUserId } from '../../../common/auth/current-user.decorator';
import { ItemIdPipe } from '../../catalog/interface/pipes/shopee-id.pipe';
import { AskProductQuestionUseCase } from '../application/use-cases/ask-product-question.use-case';
import { AskAnyQuestionDto } from './dto/ask-any-question.dto';
import { AskQuestionDto } from './dto/ask-question.dto';
import { InsightsThrottlerGuard } from './insights-throttler.guard';

@Controller('insights')
@UseGuards(InsightsThrottlerGuard)
@Throttle({ default: { limit: 10, ttl: 60_000 } })
export class InsightsController {
  constructor(private readonly askProductQuestion: AskProductQuestionUseCase) {}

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
