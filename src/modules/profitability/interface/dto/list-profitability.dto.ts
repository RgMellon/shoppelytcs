import { IsIn, ValidateIf } from 'class-validator';
import { PaginationDto } from '../../../../common/http/pagination.dto';

export class PagedPeriodQueryDto extends PaginationDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['7d', '30d', '90d'])
  period: '7d' | '30d' | '90d' = '30d';
}

export class ListProfitabilityDto extends PagedPeriodQueryDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['healthy', 'warning', 'loss', 'no_data', 'no_sales'])
  status?: 'healthy' | 'warning' | 'loss' | 'no_data' | 'no_sales';
}
