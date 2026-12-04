import { SyncAlreadyRunningError } from '../errors/sync.errors';

export class SyncGuard {
  private readonly running = new Set<string>();

  async run<T>(key: string, work: () => Promise<T>): Promise<T> {
    if (this.running.has(key)) throw new SyncAlreadyRunningError();
    this.running.add(key);
    try {
      return await work();
    } finally {
      this.running.delete(key);
    }
  }
}
