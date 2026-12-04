export interface TimeWindow {
  from: Date;
  to: Date;
}

export const DAY_MS = 86_400_000;
const MAX_WINDOW_MS = 15 * DAY_MS;

export function splitWindows({ from, to }: TimeWindow): TimeWindow[] {
  const windows: TimeWindow[] = [];
  for (let start = from.getTime(); start < to.getTime();) {
    const end = Math.min(start + MAX_WINDOW_MS, to.getTime());
    windows.push({ from: new Date(start), to: new Date(end) });
    start = end;
  }
  return windows;
}

export function lastDays(days: number, now: Date): TimeWindow {
  return { from: new Date(now.getTime() - days * DAY_MS), to: now };
}
