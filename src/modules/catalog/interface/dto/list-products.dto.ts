import { IsIn, IsOptional } from 'class-validator';
import { PaginationDto } from '../../../../common/http/pagination.dto';

export class ListProductsDto extends PaginationDto {
  @IsOptional()
  @IsIn(['active', 'inactive'])
  status?: 'active' | 'inactive';
}
