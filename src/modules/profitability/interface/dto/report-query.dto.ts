import { IsIn, ValidateIf } from 'class-validator';
import { PeriodQueryDto } from './period-query.dto';

export class ReportQueryDto extends PeriodQueryDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['json'])
  format = 'json' as const;
}
