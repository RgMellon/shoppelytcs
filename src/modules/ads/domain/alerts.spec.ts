import { addDays } from '../../../common/calendar/sao-paulo-calendar';
import { campaignAlerts, checkBalance } from './alerts';
import type { Campaign } from './campaign';
import type { CampaignDay } from './ranking';
import type { SyncLog } from './sync-log';

const now = new Date('2026-12-04T15:00:00Z');
const ago = (days: number) => addDays('2026-12-04', -days);

const campaign = (campaignId: string, rest: Partial<Campaign> = {}) =>
  ({
    campaignId,
    name: `Anuncio ${campaignId}`,
    status: 'ongoing',
    isListed: true,
    ...rest,
  }) as Campaign;

const day = (
  campaignId: string,
  daysAgo: number,
  expense: number,
  directOrders = 0,
  directGmv = 0,
): CampaignDay => ({
  campaignId,
  date: ago(daysAgo),
  impressions: 0,
  clicks: 0,
  expense,
  directOrders,
  broadOrders: 0,
  directItems: 0,
  broadItems: 0,
  directGmv,
  broadGmv: 0,
});

const found = (days: CampaignDay[], campaigns = [campaign('900')]) =>
  campaignAlerts(campaigns, days, now).map((alert) => [
    alert.type,
    alert.campaignId,
  ]);

describe('campaign alerts', () => {
  it('raises both for a campaign spending without selling', () => {
    expect(found([day('900', 1, 5)])).toEqual([
      ['low_roas', '900'],
      ['no_conversion', '900'],
    ]);
  });

  it('looks for orders from D-7 to D-1 only', () => {
    expect(found([day('900', 7, 5), day('900', 0, 0, 1, 50)])).toContainEqual([
      'no_conversion',
      '900',
    ]);
    expect(found([day('900', 8, 5), day('900', 0, 5)])).toEqual([
      ['low_roas', '900'],
    ]);
    expect(found([day('900', 1, 5), day('900', 7, 0, 1, 50)])).toEqual([]);
  });

  it('measures ROAS from D-30 to D-1, and 1.0 is enough', () => {
    expect(found([day('900', 30, 10, 1, 10)])).toEqual([]);
    expect(found([day('900', 30, 10, 1, 9.99)])).toEqual([['low_roas', '900']]);
    expect(found([day('900', 31, 10, 1, 1)])).toEqual([]);
  });

  it('ignores campaigns that are not running', () => {
    const days = [day('900', 1, 5), day('901', 1, 5), day('902', 1, 0)];

    expect(
      found(days, [
        campaign('900', { status: 'paused' }),
        campaign('901', { isListed: false }),
        campaign('902'),
      ]),
    ).toEqual([]);
  });

  it('puts the biggest spend first, with a reason and the numbers', () => {
    const alerts = campaignAlerts(
      [campaign('900'), campaign('901')],
      [day('900', 1, 5), day('901', 1, 8, 1, 2)],
      now,
    );

    expect(alerts.map((alert) => alert.campaignId)).toEqual([
      '901',
      '900',
      '900',
    ]);
    expect(alerts[0]).toMatchObject({
      type: 'low_roas',
      reason: 'Gastou R$ 8,00 nos últimos 30 dias e vendeu menos do que gastou',
      expense: 8,
      directGmv: 2,
      directRoas: 0.25,
      from: ago(30),
      to: ago(1),
    });
  });
});

describe('balance check', () => {
  const read = (rest: Partial<SyncLog> = {}) =>
    ({
      syncedFrom: ago(7),
      syncedTo: ago(1),
      startedAt: now,
      listingComplete: true,
      campaignIds: ['900'],
      errors: [],
      ...rest,
    }) as SyncLog;
  const failed = read({
    errors: [{ campaignId: '900', from: ago(7), to: ago(1), code: 'x' }],
  });
  const week = Array.from({ length: 7 }, (_, index) =>
    day('900', index + 1, 10),
  );

  it('alerts below 2 days of average spend, not at it', () => {
    expect(checkBalance(19.99, week, [read()], now).alert).toMatchObject({
      balance: 19.99,
      averageDailyExpense: 10,
      daysLeft: 2,
    });
    expect(checkBalance(20, week, [read()], now)).toEqual({
      checked: true,
      alert: null,
    });
  });

  it('averages over the days that were read only', () => {
    const two = read({ syncedFrom: ago(2) });

    expect(checkBalance(19, week, [two], now).alert?.averageDailyExpense).toBe(
      10,
    );
  });

  it('is checked with no spend and nothing failed', () => {
    expect(checkBalance(0, [], [read()], now)).toEqual({
      checked: true,
      alert: null,
    });
  });

  it('is not checked when no day of the week was read', () => {
    expect(checkBalance(0, week, [], now)).toEqual({
      checked: false,
      alert: null,
    });
  });

  it('cannot say all is well while a campaign failed, but still warns', () => {
    expect(checkBalance(500, week, [failed], now).checked).toBe(false);
    expect(checkBalance(5, week, [failed], now)).toMatchObject({
      checked: true,
      alert: { type: 'low_balance' },
    });
  });
});
