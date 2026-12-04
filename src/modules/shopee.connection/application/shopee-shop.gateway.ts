import {
  ShopeeNotConnectedError,
  ShopeeShopChangedError,
  ShopeeReconnectRequiredError,
  ShopeeRequestFailedError,
} from '../../../common/errors/shopee.errors';
import {
  needsReconnectToSync,
  type ShopeeCredential,
} from '../domain/shopee-credential.entity';
import type { ShopeeCredentialRepository } from '../domain/shopee-credential.repository';
import {
  INVALID_ACCESS_TOKEN,
  ShopeeRejectedError,
  ShopeeUnavailableError,
  type ShopeeApi,
  type ShopRequest,
} from '../domain/shopee.api';
import type { RefreshCredentialUseCase } from './use-cases/refresh-credential.use-case';

export interface ShopSession {
  shopId: bigint;
  request(request: ShopRequest): Promise<Record<string, unknown>>;
}

/** The door other domains use to call Shopee on behalf of a user's shop. */
export class ShopeeShopGateway {
  constructor(
    private readonly credentials: ShopeeCredentialRepository,
    private readonly api: ShopeeApi,
    private readonly refresh: RefreshCredentialUseCase,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async session(userId: string): Promise<ShopSession> {
    const { shopId } = await this.usableCredential(userId);
    return {
      shopId,
      request: (request) => this.request(userId, request, shopId),
    };
  }

  /** On an invalid access token, refreshes once and repeats the call once. */
  async request(userId: string, request: ShopRequest, shopId?: bigint) {
    const credential = await this.usableCredential(userId, shopId);
    try {
      return await this.api.request(credential, request);
    } catch (error) {
      if (!isInvalidToken(error)) throw publicError(error);
    }
    await this.refresh.execute(userId, { seen: credential });
    try {
      return await this.api.request(
        await this.usableCredential(userId, shopId),
        request,
      );
    } catch (error) {
      throw publicError(error);
    }
  }

  private async usableCredential(
    userId: string,
    shopId?: bigint,
  ): Promise<ShopeeCredential> {
    const credential = await this.credentials.findByUserId(userId);
    if (!credential) throw new ShopeeNotConnectedError();
    if (shopId !== undefined && credential.shopId !== shopId) {
      throw new ShopeeShopChangedError();
    }
    if (needsReconnectToSync(credential, this.now())) {
      throw new ShopeeReconnectRequiredError();
    }
    return credential;
  }
}

function isInvalidToken(error: unknown) {
  return (
    error instanceof ShopeeRejectedError &&
    error.shopeeError === INVALID_ACCESS_TOKEN
  );
}

function publicError(error: unknown) {
  if (error instanceof ShopeeRejectedError) {
    return new ShopeeRequestFailedError(error.shopeeError);
  }
  if (error instanceof ShopeeUnavailableError) {
    return new ShopeeRequestFailedError();
  }
  return error;
}
