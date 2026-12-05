import { IsIn, IsOptional, Matches, ValidateIf } from 'class-validator';
import { PaginationDto } from '../../../../common/http/pagination.dto';
import type { ListCampaignsUseCase } from '../../application/use-cases/list-campaigns.use-case';
import { CampaignDto } from './campaign.dto';
import { freshnessDto } from './freshness.dto';
import { HealthDto } from './health.dto';

type Campaigns = Awaited<ReturnType<ListCampaignsUseCase['execute']>>;

export class ListCampaignsDto extends PaginationDto {
  @IsOptional()
  @Matches(/^[a-z_]{1,50}$/)
  status?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['today', '7d', '30d', '90d'])
  period: 'today' | '7d' | '30d' | '90d' = '30d';
}

export function campaignsDto({ items, ...page }: Campaigns) {
  return {
    ...page,
    ...freshnessDto(page),
    items: items.map((row) => ({
      ...CampaignDto.from(row.campaign),
      ...HealthDto.from(row),
    })),
  };
}
