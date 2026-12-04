import { daysIn, lastDays, splitDays } from './day-window';

const now = new Date('2026-12-04T15:00:00Z');

describe('lastDays', () => {
  it('counts today as one of the days', () => {
    expect(lastDays(1, now)).toEqual({ from: '2026-12-04', to: '2026-12-04' });
    expect(lastDays(30, now)).toEqual({ from: '2026-11-05', to: '2026-12-04' });
  });

  it('takes the day from Sao Paulo, not from UTC', () => {
    expect(lastDays(1, new Date('2026-12-04T02:00:00Z')).to).toBe('2026-12-03');
  });
});

describe('splitDays', () => {
  it.each([
    [1, 1],
    [30, 1],
    [31, 2],
    [90, 3],
    [180, 6],
  ])('reads %i days in %i windows, none repeated or skipped', (days, count) => {
    const window = lastDays(days, now);
    const parts = splitDays(window);

    expect(parts).toHaveLength(count);
    expect(parts.every((part) => daysIn(part).length <= 30)).toBe(true);
    expect(parts.flatMap(daysIn)).toEqual(daysIn(window));
    expect(daysIn(window)).toHaveLength(days);
  });
});
