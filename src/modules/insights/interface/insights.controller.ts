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
import { UserThrottlerGuard } from '../../shopee.connection/interface/user-throttler.guard';
import { AskProductQuestionUseCase } from '../application/use-cases/ask-product-question.use-case';
import { AskQuestionDto } from './dto/ask-question.dto';

@Controller('insights')
export class InsightsController {
  constructor(private readonly askProductQuestion: AskProductQuestionUseCase) {}

  @Post('products/:itemId/questions')
  @HttpCode(200)
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  ask(
    @CurrentUserId() userId: string,
    @Param('itemId', ItemIdPipe) itemId: string,
    @Body() body: AskQuestionDto,
  ) {
    return this.askProductQuestion.execute(userId, itemId, body);
  }
}
