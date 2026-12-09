import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength, ValidateIf } from 'class-validator';

export class AskQuestionDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : (value as unknown),
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  question: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  from?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  to?: string;
}
