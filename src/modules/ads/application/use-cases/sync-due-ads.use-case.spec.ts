import { SyncDueAdsUseCase } from './sync-due-ads.use-case';

const accounts = {
  connectedShops: () =>
    Promise.resolve([
      { userId: 'ana', shopId: 55n },
      { userId: 'bia', shopId: 56n },
    ]),
};

describe('SyncDueAdsUseCase', () => {
  it('syncs one account at a time and goes on after a failure', async () => {
    const events: string[] = [];
    const job = new SyncDueAdsUseCase(
      accounts,
      {
        scheduled: async ({ userId }) => {
          events.push(`start ${userId}`);
          await new Promise((done) => setImmediate(done));
          events.push(`end ${userId}`);
          if (userId === 'ana') throw new Error('broken');
          return undefined as never;
        },
      },
      (userId) => events.push(`failed ${userId}`),
    );

    await job.execute();

    expect(events).toEqual([
      'start ana',
      'end ana',
      'failed ana',
      'start bia',
      'end bia',
    ]);
  });

  it('skips a run while the previous one is still going', async () => {
    let calls = 0;
    const job = new SyncDueAdsUseCase(
      accounts,
      { scheduled: () => Promise.resolve(void (calls += 1) as never) },
      () => undefined,
    );

    await Promise.all([job.execute(), job.execute()]);

    expect(calls).toBe(2);
  });
});
