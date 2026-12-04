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

export interface ShopRequest {
  method: 'GET' | 'POST';
  path: string;
  query?: Record<string, string>;
  body?: Record<string, unknown>;
}

export interface ShopAccess {
  accessToken: string;
  shopId: bigint;
}

/** What Shopee answers to a shop call whose access token is no longer good. */
export const INVALID_ACCESS_TOKEN = 'invalid_acceess_token';

export interface ShopeeApi {
  request(
    shop: ShopAccess,
    request: ShopRequest,
  ): Promise<Record<string, unknown>>;
  authorizationUrl(redirect: string): string;
  exchangeCode(code: string, shopId: bigint): Promise<AuthorizedTokens>;
  refresh(refreshToken: string, shopId: bigint): Promise<TokenPair>;
}
