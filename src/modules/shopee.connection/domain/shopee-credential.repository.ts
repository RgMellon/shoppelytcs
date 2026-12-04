import type { ShopeeCredential } from './shopee-credential.entity';

export const SHOPEE_CREDENTIAL_REPOSITORY = Symbol(
  'SHOPEE_CREDENTIAL_REPOSITORY',
);

export interface ShopeeCredentialRepository {
  findByUserId(userId: string): Promise<ShopeeCredential | null>;
  /**
   * Saves the credential of a shop Shopee has just authorized, taking the shop
   * away from any other user in the same transaction. Throws
   * DifferentShopNotSupportedError or ShopAlreadyConnectedError.
   */
  connect(credential: ShopeeCredential): Promise<void>;
}
