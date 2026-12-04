export interface ShopeeCredential {
  userId: string;
  shopId: bigint;
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
  /** Last failed refresh; set while the shop needs to be reconnected. */
  refreshFailedAt: Date | null;
  /**
   * The stored tokens could not be decrypted (the key changed), so they are
   * empty here and only a new connection brings the shop back.
   */
  tokensUnreadable?: boolean;
}

export interface ConnectionStatus {
  connected: boolean;
  needsReconnect: boolean;
  shopId: bigint | null;
  expiresAt: Date | null;
}

export function connectionStatus(
  credential: ShopeeCredential | null,
): ConnectionStatus {
  return {
    connected: credential !== null,
    needsReconnect:
      !!credential?.refreshFailedAt || !!credential?.tokensUnreadable,
    shopId: credential?.shopId ?? null,
    expiresAt: credential?.expiresAt ?? null,
  };
}

/** A marked shop keeps working while the access token it already has is valid. */
export function needsReconnectToSync(
  credential: ShopeeCredential,
  now: Date,
): boolean {
  if (credential.tokensUnreadable) return true;
  return !!credential.refreshFailedAt && credential.expiresAt <= now;
}

const MINUTE = 60_000;
export const AUTO_REFRESH_WINDOW_MS = 30 * MINUTE;
const MARKED_RETRY_MS = 60 * MINUTE;
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * MINUTE;

export function isDueForAutoRefresh(
  credential: Pick<ShopeeCredential, 'expiresAt' | 'refreshFailedAt'>,
  now: Date,
): boolean {
  const remaining = credential.expiresAt.getTime() - now.getTime();
  if (remaining >= AUTO_REFRESH_WINDOW_MS) return false;
  if (!credential.refreshFailedAt) return true;
  // A marked shop is retried hourly, until its refresh token is surely dead.
  return (
    now.getTime() - credential.refreshFailedAt.getTime() >= MARKED_RETRY_MS &&
    -remaining <= REFRESH_TOKEN_TTL_MS
  );
}

export function expiryFrom(now: Date, expiresInSeconds: number): Date {
  return new Date(now.getTime() + expiresInSeconds * 1000);
}
