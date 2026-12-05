import { IsInt, Max, Min, ValidateIf } from 'class-validator';

export class SyncAdsDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(180)
  days: number = 30;
}
