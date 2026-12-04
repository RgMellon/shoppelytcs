import { SyncDueOrdersUseCase } from './sync-due-orders.use-case';

const accounts = {
  connectedShops: () =>
    Promise.resolve([
      { userId: 'a', shopId: 1n },
      { userId: 'b', shopId: 2n },
    ]),
};

describe('SyncDueOrdersUseCase', () => {
  it('goes through the accounts one at a time, past a failing one', async () => {
    const events: string[] = [];
    const job = new SyncDueOrdersUseCase(
      accounts,
      {
        scheduled: async ({ userId }) => {
          events.push(`start ${userId}`);
          await new Promise((resolve) => setImmediate(resolve));
          events.push(`end ${userId}`);
          if (userId === 'a') throw new Error('boom');
          return null as never;
        },
      },
      (userId) => events.push(`failed ${userId}`),
    );

    await job.execute();

    expect(events).toEqual([
      'start a',
      'end a',
      'failed a',
      'start b',
      'end b',
    ]);
  });

  it('does not start a second run while one is going', async () => {
    let runs = 0;
    const job = new SyncDueOrdersUseCase(
      accounts,
      {
        scheduled: () => {
          runs += 1;
          return Promise.resolve(null as never);
        },
      },
      () => undefined,
    );

    await Promise.all([job.execute(), job.execute()]);
    expect(runs).toBe(2);
    await job.execute();
    expect(runs).toBe(4);
  });
});
