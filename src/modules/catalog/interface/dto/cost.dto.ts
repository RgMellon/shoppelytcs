import { ValidationPipe } from '@nestjs/common';
import {
  IsNumber,
  IsOptional,
  IsString,
  Max,
  ValidateBy,
  MaxLength,
  Min,
} from 'class-validator';

const MAX_AMOUNT = 99_999_999.99;

const MaxDecimals = (places: number) =>
  ValidateBy({
    name: 'maxDecimals',
    validator: {
      validate: (value) =>
        typeof value === 'number' && Number(value.toFixed(places)) === value,
      defaultMessage: (args) =>
        `${args!.property} must have at most ${places} decimal places`,
    },
  });

export class CostDto {
  @IsOptional()
  @IsNumber()
  @MaxDecimals(2)
  @Min(0)
  @Max(MAX_AMOUNT)
  filamentGrams?: number | null;

  @IsOptional()
  @IsNumber()
  @MaxDecimals(2)
  @Min(0)
  @Max(MAX_AMOUNT)
  filamentPricePerKg?: number | null;

  @IsOptional()
  @IsNumber()
  @MaxDecimals(2)
  @Min(0)
  @Max(MAX_AMOUNT)
  energyCost?: number | null;

  @IsOptional()
  @IsNumber()
  @MaxDecimals(2)
  @Min(0)
  @Max(MAX_AMOUNT)
  packagingCost?: number | null;

  @IsOptional()
  @IsNumber()
  @MaxDecimals(2)
  @Min(0)
  @Max(MAX_AMOUNT)
  failureReserve?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}

export const strictCostPipe = new ValidationPipe({
  expectedType: CostDto,
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});
