import { DAY_MS } from '../../../common/calendar/sao-paulo-calendar';
import { lastDays, splitWindows } from './sync-window';

const now = new Date('2026-12-04T15:00:00Z');

describe('splitWindows', () => {
  it.each([
    [7, 1],
    [15, 1],
    [16, 2],
    [30, 2],
    [90, 6],
  ])('covers %i days in %i contiguous windows', (days, count) => {
    const windows = splitWindows(lastDays(days, now));

    expect(windows).toHaveLength(count);
    expect(windows[0].from).toEqual(new Date(now.getTime() - days * DAY_MS));
    expect(windows.at(-1)!.to).toEqual(now);
    windows.forEach((window, index) => {
      expect(window.to.getTime() - window.from.getTime()).toBeLessThanOrEqual(
        15 * DAY_MS,
      );
      if (index) expect(window.from).toEqual(windows[index - 1].to);
    });
  });
});
