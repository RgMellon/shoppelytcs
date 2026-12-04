import { ShopeeRequestFailedError } from '../errors/shopee.errors';

export interface RetryPolicy {
  delaysMs: number[];
  retries: (error: ShopeeRequestFailedError) => boolean;
}

const DEFAULT_POLICY: RetryPolicy = {
  delaysMs: [1_000, 3_000],
  retries: (error) => error.shopeeError !== 'unexpected_response',
};

export async function withRetries<T>(
  call: () => Promise<T>,
  pause: (ms: number) => Promise<void>,
  { delaysMs, retries }: RetryPolicy = DEFAULT_POLICY,
): Promise<T> {
  for (let tries = 0; ; tries += 1) {
    try {
      return await call();
    } catch (error) {
      const retriable =
        error instanceof ShopeeRequestFailedError && retries(error);
      if (!retriable || tries === delaysMs.length) throw error;
      await pause(delaysMs[tries]);
    }
  }
}
