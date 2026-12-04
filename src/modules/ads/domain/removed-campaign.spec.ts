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

  it('puts at risk only the days from its last listing until it was gone', () => {
    expect(
      daysAtRisk(campaign, { from: '2026-11-27', to: '2026-12-11' }),
    ).toEqual({ from: '2026-12-04', to: '2026-12-05' });
    expect(
      daysAtRisk(campaign, { from: '2026-12-06', to: '2026-12-11' }),
    ).toBeNull();
  });
});
