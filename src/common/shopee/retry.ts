import { ShopeeRequestFailedError } from '../errors/shopee.errors';

const RETRY_DELAYS_MS = [1_000, 3_000];

export async function withRetries<T>(
  call: () => Promise<T>,
  pause: (ms: number) => Promise<void>,
): Promise<T> {
  for (let tries = 0; ; tries += 1) {
    try {
      return await call();
    } catch (error) {
      const retriable =
        error instanceof ShopeeRequestFailedError &&
        error.shopeeError !== 'unexpected_response';
      if (!retriable || tries === RETRY_DELAYS_MS.length) throw error;
      await pause(RETRY_DELAYS_MS[tries]);
    }
  }
}
