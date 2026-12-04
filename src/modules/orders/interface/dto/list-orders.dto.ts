import { IsISO8601, IsOptional, Matches } from 'class-validator';
import { PaginationDto } from '../../../../common/http/pagination.dto';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export class ListOrdersDto extends PaginationDto {
  @IsOptional()
  @Matches(/^[A-Z_]{1,50}$/)
  status?: string;

  @IsOptional()
  @Matches(DAY)
  @IsISO8601({ strict: true })
  from?: string;

  @IsOptional()
  @Matches(DAY)
  @IsISO8601({ strict: true })
  to?: string;
}
