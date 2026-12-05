import { freshness, pendingFailures } from './coverage';
import type { SyncError, SyncLog } from './sync-log';

const now = new Date('2026-12-10T15:00:00Z');

function log(
  from: string,
  to: string,
  startedAt: string,
  rest: Partial<SyncLog> = {},
): SyncLog {
  return {
    id: startedAt,
    trigger: 'manual',
    syncedFrom: `2026-12-${from}`,
    syncedTo: `2026-12-${to}`,
    listingComplete: true,
    campaignIds: ['900', '901'],
    campaignsFound: 2,
    campaignsSynced: 2,
    campaignsFailed: 0,
    status: 'success',
    errors: [],
    startedAt: new Date(`2026-12-${startedAt}Z`),
    finishedAt: new Date(`2026-12-${startedAt}Z`),
    ...rest,
  };
}

const failure = (
  from: string,
  to: string,
  code = 'error_param',
): SyncError => ({
  campaignId: '900',
  from: `2026-12-${from}`,
  to: `2026-12-${to}`,
  code,
});

const window = (from: string, to = '10') => ({
  from: `2026-12-${from}`,
  to: `2026-12-${to}`,
});

describe('freshness', () => {
  const week = log('04', '10', '10T12:00:00');

  it('is complete only for periods whose past days were all read', () => {
    expect(freshness([week], window('04'), now).complete).toBe(true);
    expect(freshness([week], window('03'), now).complete).toBe(false);
  });

  it('does not count a day read before it ended in Sao Paulo', () => {
    const early = log('04', '09', '10T02:00:00');

    expect(freshness([early], window('08'), now).complete).toBe(false);
    expect(freshness([early], window('09', '09'), now).complete).toBe(false);
  });

  it('needs a sync of today for the period today', () => {
    const job = log('02', '09', '10T05:00:00');

    expect(freshness([job], window('10'), now).complete).toBe(false);
    expect(freshness([week], window('10'), now).complete).toBe(true);
  });

  it('ignores a sync that did not finish the listing', () => {
    const cut = log('04', '10', '10T12:00:00', { listingComplete: false });

    expect(freshness([cut], window('04'), now).complete).toBe(false);
  });

  it('is incomplete while a campaign failure is pending', () => {
    const partial = log('04', '10', '10T12:00:00', {
      status: 'partial',
      errors: [failure('04', '10')],
    });

    expect(freshness([partial], window('04'), now)).toMatchObject({
      complete: false,
      failedCampaigns: 1,
    });
    expect(freshness([partial], window('04'), now, '901')).toMatchObject({
      complete: true,
      failedCampaigns: 0,
    });
  });

  it('takes the time of the last sync that stored something', () => {
    const failed = log('04', '10', '10T13:00:00', { status: 'failed' });

    expect(freshness([week, failed], window('04'), now).lastSyncedAt).toEqual(
      week.finishedAt,
    );
    expect(freshness([], window('04'), now).lastSyncedAt).toBeNull();
  });
});

describe('pendingFailures', () => {
  const failed = log('01', '07', '08T12:00:00', {
    errors: [failure('01', '07')],
  });
  const pending = (...logs: SyncLog[]) => [
    ...(pendingFailures(logs).get('900') ?? []),
  ];

  it('clears only the days a later sync read again', () => {
    expect(pending(failed, log('03', '09', '10T12:00:00'))).toEqual([
      '2026-12-01',
      '2026-12-02',
    ]);
  });

  it('stays when the later sync did not ask for the campaign', () => {
    const other = log('01', '09', '10T12:00:00', { campaignIds: ['901'] });

    expect(pending(failed, other)).toHaveLength(7);
  });

  it('stays when the later sync was cut', () => {
    const cut = log('01', '09', '10T12:00:00', { listingComplete: false });

    expect(pending(failed, cut)).toHaveLength(7);
  });

  it('stays whole when Shopee refuses a removed campaign', () => {
    const removed = log('01', '09', '10T12:00:00', {
      errors: [failure('08', '09', 'campaign_removed')],
    });

    expect(pending(failed, removed)).toHaveLength(9);
  });
});
