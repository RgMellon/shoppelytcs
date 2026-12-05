import type { GetCampaignPerformanceUseCase } from '../../application/use-cases/get-campaign-performance.use-case';
import { CampaignDto } from './campaign.dto';
import { freshnessDto } from './freshness.dto';

type Performance = Awaited<
  ReturnType<GetCampaignPerformanceUseCase['execute']>
>;

export interface PerformanceDto {
  campaign: CampaignDto;
  period: string;
  from: string;
  to: string;
  complete: boolean;
  lastSyncedAt: string | null;
  failedCampaigns: number;
  days: PerformanceDto.Day[];
}

export namespace PerformanceDto {
  export interface Day {
    date: string;
    impressions: number;
    clicks: number;
    ctr: number | null;
    expense: number;
    costPerClick: number | null;
    directOrders: number;
    directItems: number;
    directGmv: number;
    directRoas: number | null;
    directAcos: number | null;
    directConversionRate: number | null;
    directCostPerOrder: number | null;
    broadOrders: number;
    broadItems: number;
    broadGmv: number;
    broadRoas: number | null;
    broadAcos: number | null;
    broadConversionRate: number | null;
    broadCostPerOrder: number | null;
  }

  export function from({
    campaign,
    days,
    ...rest
  }: Performance): PerformanceDto {
    return {
      ...rest,
      ...freshnessDto(rest),
      campaign: CampaignDto.from(campaign),
      days: days.map(toDay),
    };
  }

  function toDay({
    direct,
    broad,
    directItems,
    broadItems,
    ...day
  }: Performance['days'][number]): Day {
    return {
      ...day,
      directOrders: direct.orders,
      directItems,
      directGmv: direct.gmv,
      directRoas: direct.roas,
      directAcos: direct.acos,
      directConversionRate: direct.conversionRate,
      directCostPerOrder: direct.costPerOrder,
      broadOrders: broad.orders,
      broadItems,
      broadGmv: broad.gmv,
      broadRoas: broad.roas,
      broadAcos: broad.acos,
      broadConversionRate: broad.conversionRate,
      broadCostPerOrder: broad.costPerOrder,
    };
  }
}
