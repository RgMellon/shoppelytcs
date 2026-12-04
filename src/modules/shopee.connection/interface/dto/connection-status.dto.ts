export interface ConnectionStatusDto {
  connected: boolean;
  needsReconnect: boolean;
  shopId: string | null;
  expiresAt: string | null;
}

export namespace ConnectionStatusDto {
  export function from(status: {
    connected: boolean;
    needsReconnect: boolean;
    shopId: bigint | null;
    expiresAt: Date | null;
  }): ConnectionStatusDto {
    return {
      connected: status.connected,
      needsReconnect: status.needsReconnect,
      shopId: status.shopId?.toString() ?? null,
      expiresAt: status.expiresAt?.toISOString() ?? null,
    };
  }
}
