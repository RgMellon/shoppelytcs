export const SHOPEE_API = Symbol('SHOPEE_API');

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AuthorizedTokens extends TokenPair {
  /** Shops Shopee says the code was issued for. */
  shopIds: bigint[];
}

/** Shopee answered with a non-empty `error`. */
export class ShopeeRejectedError extends Error {
  constructor(readonly shopeeError: string) {
    super(`Shopee rejected the request: ${shopeeError}`);
  }
}

/** No usable answer: timeout, network failure or an unexpected response. */
export class ShopeeUnavailableError extends Error {
  constructor(reason: string) {
    super(`Shopee is unavailable: ${reason}`);
  }
}

export interface ShopeeApi {
  authorizationUrl(redirect: string): string;
  exchangeCode(code: string, shopId: bigint): Promise<AuthorizedTokens>;
  refresh(refreshToken: string, shopId: bigint): Promise<TokenPair>;
}
