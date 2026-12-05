import type { Campaign } from './campaign';
import { daysAtRisk, isStillRequested } from './removed-campaign';

const campaign = {
  lastListedAt: new Date('2026-12-04T05:00:00Z'),
  unlistedAt: new Date('2026-12-05T05:00:00Z'),
} as Campaign;

describe('a campaign that left the listing', () => {
  it('is requested for 8 days after the last listing that had it', () => {
    expect(isStillRequested(campaign, new Date('2026-12-12T05:00:00Z'))).toBe(
      true,
    );
    expect(isStillRequested(campaign, new Date('2026-12-12T05:00:01Z'))).toBe(
      false,
    );
  });

  it('puts at risk the days nobody read, up to the day it was gone', () => {
    const window = { from: '2026-12-01', to: '2026-12-11' };

    expect(daysAtRisk(campaign, window)).toEqual([
      { from: '2026-12-01', to: '2026-12-05' },
    ]);
    expect(
      daysAtRisk(campaign, window, new Set(['2026-12-02', '2026-12-03'])),
    ).toEqual([
      { from: '2026-12-01', to: '2026-12-01' },
      { from: '2026-12-04', to: '2026-12-05' },
    ]);
    expect(
      daysAtRisk(campaign, { from: '2026-12-06', to: '2026-12-11' }),
    ).toEqual([]);
  });
});
