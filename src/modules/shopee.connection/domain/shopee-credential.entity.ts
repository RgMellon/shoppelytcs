export interface ShopeeCredential {
  userId: string;
  shopId: bigint;
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
  /** Last failed refresh; set while the shop needs to be reconnected. */
  refreshFailedAt: Date | null;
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
    needsReconnect: !!credential?.refreshFailedAt,
    shopId: credential?.shopId ?? null,
    expiresAt: credential?.expiresAt ?? null,
  };
}

/** A marked shop keeps working while the access token it already has is valid. */
export function needsReconnectToSync(
  credential: ShopeeCredential,
  now: Date,
): boolean {
  return !!credential.refreshFailedAt && credential.expiresAt <= now;
}

export function expiryFrom(now: Date, expiresInSeconds: number): Date {
  return new Date(now.getTime() + expiresInSeconds * 1000);
}
