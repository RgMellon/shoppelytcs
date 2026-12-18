import { Type } from 'class-transformer';
import { IsNumber, IsOptional, Max, Min } from 'class-validator';

const MAX_AMOUNT = 100_000;
const TWO_DECIMALS = { maxDecimalPlaces: 2 };

export class SimulationQueryDto {
  @Type(() => Number)
  @IsNumber(TWO_DECIMALS)
  @Min(0.01)
  @Max(MAX_AMOUNT)
  price: number;

  @Type(() => Number)
  @IsNumber(TWO_DECIMALS)
  @Min(0)
  @Max(MAX_AMOUNT)
  unitCost: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber(TWO_DECIMALS)
  @Min(0)
  @Max(MAX_AMOUNT)
  packagingCost: number = 0;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(90)
  targetMarginPct: number = 20;
}
