import type { SummarizeAdsUseCase } from '../../application/use-cases/summarize-ads.use-case';
import { freshnessDto } from './freshness.dto';
import { HealthDto } from './health.dto';

type Summary = Awaited<ReturnType<SummarizeAdsUseCase['execute']>>;

export function summaryDto(summary: Summary) {
  const { period, from, to } = summary;
  return {
    period,
    from,
    to,
    ...freshnessDto(summary),
    ...HealthDto.from(summary),
  };
}
