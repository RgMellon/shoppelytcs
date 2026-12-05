import { ShopeeRequestFailedError } from '../../../../common/errors/shopee.errors';
import type { AdRepository } from '../../domain/ad.repository';
import type { AdSession } from '../../domain/ad.source';
import type { SyncResult } from '../../domain/sync-log';
import { syncStatus } from '../../domain/sync-log';
import { SyncAdsUseCase } from './sync-ads.use-case';

const now = new Date('2026-12-04T15:00:00Z');

function run(answers: (string | null)[]) {
  let asked = 0;
  let result: SyncResult | undefined;
  const session: AdSession = {
    shopId: 55n,
    listPage: () =>
      Promise.resolve({
        campaigns: [{ campaignId: '900', adType: 'manual' }],
        hasNextPage: false,
      }),
    settings: () => Promise.resolve([]),
    performance: () => {
      const answer = asked < answers.length ? answers[asked] : null;
      asked += 1;
      if (answer === null) return Promise.resolve(new Map());
      return Promise.reject(new ShopeeRequestFailedError(answer || undefined));
    },
  };
  const ads = {
    finishedLogs: () => Promise.resolve([]),
    startLog: () => Promise.resolve({ id: 'log', startedAt: now }),
    saveListed: () => Promise.resolve(),
    markUnlisted: () => Promise.resolve(),
    findUnlisted: () => Promise.resolve([]),
    finishLog: (_: string, finished: SyncResult) => {
      result = finished;
      return Promise.resolve(finished);
    },
  } as unknown as AdRepository;
  const useCase = new SyncAdsUseCase(
    ads,
    { open: () => Promise.resolve(session) },
    () => now,
  );
  return useCase.execute('ana', 180).then(() => ({ asked, result: result! }));
}

describe('SyncAdsUseCase', () => {
  it('stops after 5 calls in a row without answer or over the limit', async () => {
    const { asked, result } = await run(['', 'error_auth', '', '', '', '']);

    expect(asked).toBe(5);
    expect(result.listingComplete).toBe(false);
  });

  it.each([
    ['an answer', null],
    ['a refusal', 'error_param'],
  ])('starts counting again after %s', async (_, between) => {
    const { asked, result } = await run(['', '', '', '', between, '']);

    expect(asked).toBe(6);
    expect(result.listingComplete).toBe(true);
  });
});

describe('syncStatus', () => {
  const error = { campaignId: '900', from: null, to: null, code: 'x' };

  it('tells success, partial and failed apart', () => {
    expect(syncStatus(0, [])).toBe('success');
    expect(syncStatus(1, [error])).toBe('partial');
    expect(syncStatus(0, [error])).toBe('failed');
  });
});
