import { IsString, ValidateIf } from 'class-validator';
import { AskQuestionDto } from './ask-question.dto';

export class AskAnyQuestionDto extends AskQuestionDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  itemId?: string;
}
