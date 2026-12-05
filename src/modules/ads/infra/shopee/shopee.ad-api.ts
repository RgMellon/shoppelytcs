import { ShopeeRequestFailedError } from '../../../../common/errors/shopee.errors';
import type { Pacer } from '../../../../common/shopee/pacer';
import {
  flag,
  integer,
  optionalNumber,
  optionalText,
  record,
  records,
  type Payload,
} from '../../../../common/shopee/payload';
import { withRetries, type RetryPolicy } from '../../../../common/shopee/retry';
import type { ShopeeShopGateway } from '../../../shopee.connection/application/shopee-shop.gateway';
import type { AdSession, AdSource, CampaignPage } from '../../domain/ad.source';
import { callFailure } from '../../domain/call-failure';
import type { CampaignSettings } from '../../domain/campaign';
import type { DayWindow } from '../../domain/day-window';
import type { DraftDay } from '../../domain/performance';

const LIST_LIMIT = 5000;
const GAP_AFTER_CALL_MS = 200;

export const ADS_RETRIES: RetryPolicy = {
  delaysMs: [1_000, 3_000, 9_000],
  retries: (error) => callFailure(error.shopeeError) === 'unanswered',
};

type Gateway = Pick<ShopeeShopGateway, 'session'>;
type ShopSession = Awaited<ReturnType<Gateway['session']>>;

export class ShopeeAdApi implements AdSource {
  constructor(
    private readonly gateway: Gateway,
    private readonly pacer: Pick<Pacer, 'wait'>,
    private readonly pause: (ms: number) => Promise<void>,
  ) {}

  async open(userId: string): Promise<AdSession> {
    const session = await this.gateway.session(userId, () =>
      this.pacer.wait(GAP_AFTER_CALL_MS),
    );
    return {
      shopId: session.shopId,
      listPage: (offset) => this.listPage(session, offset),
      settings: (campaignIds) => this.settings(session, campaignIds),
      performance: (campaignIds, window) =>
        this.performance(session, campaignIds, window),
      balance: () => this.balance(session),
    };
  }

  private async listPage(
    session: ShopSession,
    offset: number,
  ): Promise<CampaignPage> {
    const response = await this.get(
      session,
      'get_product_level_campaign_id_list',
      { offset: String(offset), limit: String(LIST_LIMIT) },
    );
    return {
      campaigns: records(response.campaign_list).map((campaign) => ({
        campaignId: String(integer(campaign.campaign_id)),
        adType: shortText(campaign.ad_type),
      })),
      hasNextPage: flag(response.has_next_page),
    };
  }

  private async settings(session: ShopSession, campaignIds: string[]) {
    const response = await this.get(
      session,
      'get_product_level_campaign_setting_info',
      { campaign_id_list: campaignIds.join(','), info_type_list: '1' },
    );
    return records(response.campaign_list).flatMap(toSettings);
  }

  private async performance(
    session: ShopSession,
    campaignIds: string[],
    { from, to }: DayWindow,
  ) {
    const response = await this.get(
      session,
      'get_product_campaign_daily_performance',
      {
        campaign_id_list: campaignIds.join(','),
        start_date: shopeeDay(from),
        end_date: shopeeDay(to),
      },
    );
    const performance = new Map<string, DraftDay[]>();
    for (const campaign of records(response.campaign_list)) {
      const id = String(integer(campaign.campaign_id));
      const rows = Array.isArray(campaign.metrics_list)
        ? campaign.metrics_list.map(toDay)
        : [];
      performance.set(id, [...(performance.get(id) ?? []), ...rows]);
    }
    return performance;
  }

  private async balance(session: ShopSession) {
    const response = await this.get(session, 'get_total_balance', {});
    const balance = optionalNumber(response.total_balance);
    const measuredAt = time(response.data_timestamp);
    if (balance === null || !measuredAt) {
      throw new ShopeeRequestFailedError('unexpected_response');
    }
    return { balance, measuredAt };
  }

  private get(
    session: ShopSession,
    endpoint: string,
    query: Record<string, string>,
  ): Promise<Payload> {
    return withRetries(
      async () => {
        const body = await session.request({
          method: 'GET',
          path: `/api/v2/ads/${endpoint}`,
          query,
        });
        return record(body.response);
      },
      this.pause,
      ADS_RETRIES,
    );
  }
}

function toSettings(campaign: Payload): CampaignSettings[] {
  const info = object(campaign.common_info);
  if (!info) return [];
  const duration = object(info.campaign_duration);
  const budget = optionalNumber(info.campaign_budget);
  return [
    {
      campaignId: String(integer(campaign.campaign_id)),
      name: optionalText(info.ad_name),
      adType: shortText(info.ad_type),
      placement: shortText(info.campaign_placement),
      status: shortText(info.campaign_status),
      itemIds: itemIds(info.item_id_list),
      budget: budget !== null && budget >= 0 && budget < 1e10 ? budget : null,
      duration: duration && {
        startsAt: time(duration.start_time),
        endsAt:
          optionalNumber(duration.end_time) === null
            ? undefined
            : time(duration.end_time),
      },
    },
  ];
}

function toDay(value: unknown): DraftDay {
  const row = object(value) ?? {};
  return {
    date: isoDay(row.date),
    impressions: optionalNumber(row.impression),
    clicks: optionalNumber(row.clicks),
    expense: optionalNumber(row.expense),
    directOrders: optionalNumber(row.direct_order),
    broadOrders: optionalNumber(row.broad_order),
    directItems: optionalNumber(row.direct_order_amount),
    broadItems: optionalNumber(row.broad_order_amount),
    directGmv: optionalNumber(row.direct_gmv),
    broadGmv: optionalNumber(row.broad_gmv),
  };
}

function object(value: unknown): Payload | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Payload)
    : null;
}

function shortText(value: unknown) {
  return optionalText(value)?.slice(0, 50) ?? null;
}

function itemIds(value: unknown) {
  if (!Array.isArray(value)) return null;
  return value
    .filter((id): id is number => Number.isSafeInteger(id) && id > 0)
    .map(String);
}

function time(value: unknown) {
  const seconds = optionalNumber(value);
  return seconds && seconds > 0 ? new Date(seconds * 1000) : null;
}

function shopeeDay(day: string) {
  return day.split('-').reverse().join('-');
}

function isoDay(value: unknown) {
  const parts =
    typeof value === 'string' && /^(\d{2})-(\d{2})-(\d{4})$/.exec(value);
  return parts ? `${parts[3]}-${parts[2]}-${parts[1]}` : null;
}
