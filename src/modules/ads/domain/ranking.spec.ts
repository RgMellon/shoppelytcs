import type { Campaign } from './campaign';
import { rankBySpend, type CampaignDay } from './ranking';

const campaign = (campaignId: string) => ({ campaignId }) as Campaign;

const spent = (campaignId: string, expense: number): CampaignDay => ({
  campaignId,
  date: '2026-12-01',
  impressions: 0,
  clicks: 0,
  expense,
  directOrders: 0,
  broadOrders: 0,
  directItems: 0,
  broadItems: 0,
  directGmv: 0,
  broadGmv: 0,
});

describe('rankBySpend', () => {
  it('orders by spend, then by id, keeping the idle campaigns', () => {
    const ranked = rankBySpend(['100', '9', '20', '3'].map(campaign), [
      spent('20', 1),
      spent('3', 2),
      spent('20', 4),
    ]);

    expect(ranked.map((row) => [row.campaign.campaignId, row.expense])).toEqual(
      [
        ['20', 5],
        ['3', 2],
        ['9', 0],
        ['100', 0],
      ],
    );
  });
});
