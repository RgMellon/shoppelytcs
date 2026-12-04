import { IsInt, Max, Min, ValidateIf } from 'class-validator';

export class SyncOrdersDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(90)
  days: number = 30;
}
