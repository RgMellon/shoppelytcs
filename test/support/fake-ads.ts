import { addDays, dayOf } from '../../src/common/calendar/sao-paulo-calendar';
import { type FakeAnswer, type FakeCall, tokens } from './fake-shopee';

export const adDay = (daysBack: number) =>
  addDays(dayOf(new Date()), -daysBack);

export interface FakeDay {
  impression?: number;
  clicks?: number;
  expense?: number;
  direct_order?: number;
  broad_order?: number;
  direct_order_amount?: number;
  broad_order_amount?: number;
  direct_gmv?: number;
  broad_gmv?: number;
}

export interface FakeCampaign {
  id: number;
  name?: string;
  status?: string;
  itemId?: number;
  budget?: number;
  days?: Record<string, FakeDay>;
}

const EMPTY: Required<FakeDay> = {
  impression: 0,
  clicks: 0,
  expense: 0,
  direct_order: 0,
  broad_order: 0,
  direct_order_amount: 0,
  broad_order_amount: 0,
  direct_gmv: 0,
  broad_gmv: 0,
};

export class FakeAds {
  campaigns: FakeCampaign[] = [];
  pageSize = 5000;
  balance: Record<string, unknown> = {
    total_balance: 100,
    data_timestamp: 1_796_405_617,
  };
  error: (call: FakeCall) => string | null = () => null;
  delayMs = 0;

  reset(campaigns: FakeCampaign[] = []) {
    this.campaigns = campaigns;
    this.pageSize = 5000;
    this.balance = { total_balance: 100, data_timestamp: 1_796_405_617 };
    this.error = () => null;
    this.delayMs = 0;
  }

  answer = (call: FakeCall): FakeAnswer => {
    if (call.path.startsWith('/api/v2/auth/')) return tokens(1);
    const error = this.error(call);
    if (error) return { body: { error } };
    const respond = (response: object) => ({
      body: { error: '', response },
      delayMs: this.delayMs,
    });
    if (call.path.endsWith('/get_total_balance')) return respond(this.balance);
    if (call.path.endsWith('/get_product_level_campaign_id_list')) {
      const offset = Number(call.query.offset);
      return respond({
        campaign_list: this.campaigns
          .slice(offset, offset + this.pageSize)
          .map((campaign) => ({
            campaign_id: campaign.id,
            ad_type: 'manual',
          })),
        has_next_page: offset + this.pageSize < this.campaigns.length,
      });
    }
    const ids = call.query.campaign_id_list.split(',').map(Number);
    const wanted = ids.map((id) =>
      this.campaigns.find((campaign) => campaign.id === id),
    );
    if (wanted.some((campaign) => !campaign)) {
      return { body: { error: 'error_param' } };
    }
    const campaigns = wanted as FakeCampaign[];
    if (call.path.endsWith('/get_product_level_campaign_setting_info')) {
      return respond({ campaign_list: campaigns.map(settings) });
    }
    const from = isoDay(call.query.start_date);
    const to = isoDay(call.query.end_date);
    return respond({
      campaign_list: campaigns.map((campaign) => ({
        campaign_id: campaign.id,
        metrics_list: range(from, to).map((day) => ({
          date: day.split('-').reverse().join('-'),
          ...EMPTY,
          ...campaign.days?.[day],
        })),
      })),
    });
  };
}

function settings(campaign: FakeCampaign) {
  return {
    campaign_id: campaign.id,
    common_info: {
      ad_name: campaign.name ?? `Anuncio ${campaign.id}`,
      ad_type: 'manual',
      campaign_status: campaign.status ?? 'ongoing',
      campaign_placement: 'all',
      campaign_budget: campaign.budget ?? 15,
      campaign_duration: { start_time: 1_771_297_200, end_time: 0 },
      item_id_list: [campaign.itemId ?? campaign.id + 1000],
    },
  };
}

function isoDay(value: string) {
  return value.split('-').reverse().join('-');
}

function range(from: string, to: string) {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}
