import {
  ShopeeRejectedError,
  ShopeeUnavailableError,
  type AuthorizedTokens,
  type ShopAccess,
  type ShopeeApi,
  type ShopRequest,
  type TokenPair,
} from '../../domain/shopee.api';
import { shopeeSignature } from './shopee.signature';

export interface ShopeeConfig {
  baseUrl: string;
  partnerId: string;
  partnerKey: string;
  timeoutMs?: number;
}

type Body = Record<string, unknown>;

/** Errors raised here never carry the signed URL or a response body. */
export class ShopeeHttpApi implements ShopeeApi {
  constructor(
    private readonly config: ShopeeConfig,
    private readonly now: () => Date = () => new Date(),
  ) {}

  authorizationUrl(redirect: string): string {
    return this.signedUrl('/api/v2/shop/auth_partner', { redirect }).toString();
  }

  async exchangeCode(code: string, shopId: bigint): Promise<AuthorizedTokens> {
    const body = await this.send(
      this.signedUrl('/api/v2/auth/token/get'),
      this.post({ code, shop_id: Number(shopId) }),
    );
    const shops = Array.isArray(body.shop_id_list) ? body.shop_id_list : [];
    return {
      ...this.tokenPair(body),
      shopIds: shops
        .filter((id): id is number => Number.isSafeInteger(id))
        .map((id) => BigInt(id)),
    };
  }

  async refresh(refreshToken: string, shopId: bigint): Promise<TokenPair> {
    const body = await this.send(
      this.signedUrl('/api/v2/auth/access_token/get'),
      this.post({ refresh_token: refreshToken, shop_id: Number(shopId) }),
    );
    return this.tokenPair(body);
  }

  request(shop: ShopAccess, { method, path, query, body }: ShopRequest) {
    const url = this.signedUrl(path, query, shop);
    return this.send(
      url,
      method === 'POST'
        ? {
            method,
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body ?? {}),
          }
        : { method },
    );
  }

  private tokenPair(body: Body) {
    const { access_token, refresh_token, expire_in } = body;
    if (
      typeof access_token !== 'string' ||
      typeof refresh_token !== 'string' ||
      typeof expire_in !== 'number' ||
      !access_token ||
      !refresh_token
    ) {
      throw new ShopeeUnavailableError('response without tokens');
    }
    return {
      accessToken: access_token,
      refreshToken: refresh_token,
      expiresIn: expire_in,
    };
  }

  private post(payload: Body): RequestInit {
    return {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        partner_id: Number(this.config.partnerId),
      }),
    };
  }

  private signedUrl(
    path: string,
    query: Record<string, string> = {},
    shop?: ShopAccess,
  ): URL {
    const { baseUrl, partnerId, partnerKey } = this.config;
    const timestamp = Math.floor(this.now().getTime() / 1000);
    const url = new URL(path, baseUrl);
    const access = shop && {
      access_token: shop.accessToken,
      shop_id: shop.shopId.toString(),
    };
    url.search = new URLSearchParams({
      ...query,
      partner_id: partnerId,
      timestamp: String(timestamp),
      sign: shopeeSignature(
        partnerKey,
        partnerId,
        path,
        timestamp,
        access ? `${access.access_token}${access.shop_id}` : '',
      ),
      ...access,
    }).toString();
    return url;
  }

  private async send(url: URL, init: RequestInit): Promise<Body> {
    let status: number;
    let body: Body | null;
    try {
      const response = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(this.config.timeoutMs ?? 10_000),
      });
      status = response.status;
      body = parse(await response.text());
    } catch {
      throw new ShopeeUnavailableError('no response');
    }
    if (typeof body?.error === 'string' && body.error) {
      throw new ShopeeRejectedError(body.error);
    }
    if (status < 200 || status >= 300 || !body) {
      throw new ShopeeUnavailableError(`unexpected response, status ${status}`);
    }
    return body;
  }
}

function parse(text: string): Body | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null ? (value as Body) : null;
  } catch {
    return null;
  }
}
