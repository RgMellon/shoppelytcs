export const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export class Pacer {
  private nextSlot = 0;

  constructor(
    private readonly intervalMs: number,
    private readonly pause: (ms: number) => Promise<void> = sleep,
    private readonly now: () => number = () => performance.now(),
  ) {}

  async wait(gapMs: number = this.intervalMs): Promise<void> {
    const now = this.now();
    const slot = Math.max(now, this.nextSlot);
    this.nextSlot = slot + gapMs;
    if (slot > now) await this.pause(Math.ceil(slot - now) + 1);
  }
}
