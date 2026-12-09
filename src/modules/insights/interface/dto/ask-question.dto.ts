import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsObject,
  IsString,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

class PastExchangeDto {
  @IsString()
  @MaxLength(500)
  question: string;

  @IsString()
  @MaxLength(4000)
  answer: string;
}

export class AskQuestionDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : (value as unknown),
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  question: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(10)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => PastExchangeDto)
  history?: PastExchangeDto[];

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  from?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  to?: string;
}
