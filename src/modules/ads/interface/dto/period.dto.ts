import { IsIn, ValidateIf } from 'class-validator';

export class PeriodQueryDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['today', '7d', '30d', '90d'])
  period: 'today' | '7d' | '30d' | '90d' = '30d';
}
