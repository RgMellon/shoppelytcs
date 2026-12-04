import {
  ShopeeCredentialNotFoundError,
  ShopeeRefreshFailedError,
} from '../../../../common/errors/shopee.errors';
import {
  connectionStatus,
  expiryFrom,
  type ConnectionStatus,
  type ShopeeCredential,
} from '../../domain/shopee-credential.entity';
import type {
  Locked,
  ShopeeCredentialRepository,
} from '../../domain/shopee-credential.repository';
import {
  ShopeeRejectedError,
  ShopeeUnavailableError,
  type ShopeeApi,
} from '../../domain/shopee.api';

type Outcome = ShopeeCredential | 'missing' | 'failed';

/**
 * The wait for the lock spends the same transaction that has to save the answer.
 * Past this, a 10s Shopee call could finish too late and the new pair be lost.
 */
const LOCK_WAIT_LIMIT_MS = 15_000;

export interface RefreshOptions {
  /** The credential the caller decided on; defaults to the one read now. */
  seen?: ShopeeCredential;
  /** Checked again once the lock is held. */
  onlyIf?: (current: ShopeeCredential) => boolean;
}

export class RefreshCredentialUseCase {
  private readonly inFlight = new Set<Promise<unknown>>();
  private stopping = false;

  constructor(
    private readonly credentials: ShopeeCredentialRepository,
    private readonly api: ShopeeApi,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Rotates the pair, or uses the one a concurrent refresh has just saved. */
  async execute(
    userId: string,
    options: RefreshOptions = {},
  ): Promise<ConnectionStatus> {
    if (this.stopping) throw new ShopeeRefreshFailedError();
    const running = this.run(userId, options);
    this.inFlight.add(running);
    try {
      return await running;
    } finally {
      this.inFlight.delete(running);
    }
  }

  get isStopping() {
    return this.stopping;
  }

  /** Refuses new refreshes and waits for the running ones to be saved. */
  async shutdown(): Promise<void> {
    this.stopping = true;
    await Promise.allSettled([...this.inFlight]);
  }

  private async run(userId: string, { seen, onlyIf }: RefreshOptions) {
    const before = seen ?? (await this.credentials.findByUserId(userId));
    if (!before) throw new ShopeeCredentialNotFoundError();

    const queuedAt = this.now().getTime();
    const outcome = await this.credentials.withLock<Outcome>(
      userId,
      (current) => this.rotate(before, current, onlyIf, queuedAt),
    );
    if (outcome === 'missing') throw new ShopeeCredentialNotFoundError();
    if (outcome === 'failed') throw new ShopeeRefreshFailedError();
    return connectionStatus(outcome);
  }

  private async rotate(
    before: ShopeeCredential,
    current: ShopeeCredential | null,
    onlyIf: RefreshOptions['onlyIf'],
    queuedAt: number,
  ): Promise<Locked<Outcome>> {
    if (!current) return { result: 'missing' };
    if (onlyIf && !onlyIf(current)) return { result: current };
    if (current.refreshToken !== before.refreshToken) {
      return { result: current };
    }
    if (failedSince(before, current)) return { result: 'failed' };
    if (current.tokensUnreadable) return { result: 'failed' };
    if (this.now().getTime() - queuedAt > LOCK_WAIT_LIMIT_MS) {
      return { result: 'failed' };
    }
    // Waiting for the lock may have outlived the decision to stop.
    if (this.stopping) return { result: 'failed' };

    try {
      const pair = await this.api.refresh(current.refreshToken, current.shopId);
      const refreshed = {
        ...current,
        accessToken: pair.accessToken,
        refreshToken: pair.refreshToken,
        expiresAt: expiryFrom(this.now(), pair.expiresIn),
        refreshFailedAt: null,
      };
      return { save: refreshed, result: refreshed };
    } catch (error) {
      const rejected = error instanceof ShopeeRejectedError;
      if (!rejected && !(error instanceof ShopeeUnavailableError)) throw error;
      // Silence does not mark a shop; on a marked one it still counts as a try.
      if (!rejected && !current.refreshFailedAt) return { result: 'failed' };
      return {
        save: { ...current, refreshFailedAt: this.now() },
        result: 'failed',
      };
    }
  }
}

function failedSince(before: ShopeeCredential, current: ShopeeCredential) {
  return (
    current.refreshFailedAt?.getTime() !== before.refreshFailedAt?.getTime()
  );
}
