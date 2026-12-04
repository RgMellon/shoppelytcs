import type { ShopeeCredential } from './shopee-credential.entity';

export const SHOPEE_CREDENTIAL_REPOSITORY = Symbol(
  'SHOPEE_CREDENTIAL_REPOSITORY',
);

export interface Locked<T> {
  /** Saved before the lock is released. */
  save?: ShopeeCredential;
  result: T;
}

export type RefreshSchedule = Pick<
  ShopeeCredential,
  'userId' | 'expiresAt' | 'refreshFailedAt'
>;

export type ConnectedShop = Pick<ShopeeCredential, 'userId' | 'shopId'>;

export interface ShopeeCredentialRepository {
  listShops(): Promise<ConnectedShop[]>;
  /** Reads no token, so one unreadable row cannot stop the others. */
  listExpiringBefore(limit: Date): Promise<RefreshSchedule[]>;
  /**
   * Runs `work` with the user's credential locked against every other writer,
   * across instances, and reads it only after the lock is held.
   */
  withLock<T>(
    userId: string,
    work: (credential: ShopeeCredential | null) => Promise<Locked<T>>,
  ): Promise<T>;
  findByUserId(userId: string): Promise<ShopeeCredential | null>;
  /**
   * Saves the credential of a shop Shopee has just authorized, taking the shop
   * away from any other user in the same transaction. Throws
   * DifferentShopNotSupportedError or ShopAlreadyConnectedError.
   */
  connect(credential: ShopeeCredential): Promise<void>;
}
