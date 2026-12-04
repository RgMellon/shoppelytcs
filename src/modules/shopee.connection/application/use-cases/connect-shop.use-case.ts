import {
  DifferentShopNotSupportedError,
  InvalidCallbackError,
  InvalidStateError,
  MainAccountNotSupportedError,
  ShopeeRequestFailedError,
  ShopIdMismatchError,
} from '../../../../common/errors/shopee.errors';
import type { ConnectionState } from '../../domain/connection-state';
import {
  connectionStatus,
  expiryFrom,
  type ConnectionStatus,
} from '../../domain/shopee-credential.entity';
import type { ShopeeCredentialRepository } from '../../domain/shopee-credential.repository';
import {
  ShopeeRejectedError,
  ShopeeUnavailableError,
  type ShopeeApi,
} from '../../domain/shopee.api';

export interface ConnectShopInput {
  userId: string;
  code?: string;
  shopId?: string;
  state?: string;
  mainAccountId?: string;
}

export class ConnectShopUseCase {
  constructor(
    private readonly credentials: ShopeeCredentialRepository,
    private readonly api: ShopeeApi,
    private readonly state: ConnectionState,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(input: ConnectShopInput): Promise<ConnectionStatus> {
    if (input.mainAccountId && !input.shopId) {
      throw new MainAccountNotSupportedError();
    }
    const shopId = parseShopId(input.shopId);
    if (!input.code || !input.state || shopId === null) {
      throw new InvalidCallbackError();
    }
    if (!(await this.state.belongsTo(input.state, input.userId))) {
      throw new InvalidStateError();
    }
    const current = await this.credentials.findByUserId(input.userId);
    if (current && current.shopId !== shopId) {
      throw new DifferentShopNotSupportedError();
    }

    const tokens = await this.exchange(input.code, shopId);
    // Shopee accepts any shop_id on the exchange, so the answer is what proves it.
    if (!tokens.shopIds.includes(shopId)) throw new ShopIdMismatchError();

    const credential = {
      userId: input.userId,
      shopId,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresAt: expiryFrom(this.now(), tokens.expiresIn),
      refreshFailedAt: null,
    };
    await this.credentials.connect(credential);
    return connectionStatus(credential);
  }

  private async exchange(code: string, shopId: bigint) {
    try {
      return await this.api.exchangeCode(code, shopId);
    } catch (error) {
      if (
        error instanceof ShopeeRejectedError ||
        error instanceof ShopeeUnavailableError
      ) {
        throw new ShopeeRequestFailedError();
      }
      throw error;
    }
  }
}

function parseShopId(value: string | undefined): bigint | null {
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  return Number.isSafeInteger(Number(value)) ? BigInt(value) : null;
}
