import { DomainError } from './domain.error';

export class InvalidCallbackError extends DomainError {
  readonly code = 'invalid_callback';

  constructor() {
    super('code, shop_id and state are required, and shop_id must be positive');
  }
}

export class MainAccountNotSupportedError extends DomainError {
  readonly code = 'main_account_not_supported';

  constructor() {
    super('Authorize a shop, not a main account');
  }
}

export class InvalidStateError extends DomainError {
  readonly code = 'invalid_state';

  constructor() {
    super('The connection request is invalid or expired; start again');
  }
}

export class ShopIdMismatchError extends DomainError {
  readonly code = 'shop_id_mismatch';

  constructor() {
    super('Shopee did not authorize this shop_id');
  }
}

export class DifferentShopNotSupportedError extends DomainError {
  readonly code = 'different_shop_not_supported';

  constructor() {
    super('This account is already connected to another shop');
  }
}

export class ShopAlreadyConnectedError extends DomainError {
  readonly code = 'shop_already_connected';

  constructor() {
    super('This shop was just connected by another account');
  }
}

export class ShopeeRequestFailedError extends DomainError {
  readonly code = 'shopee_request_failed';

  /** `shopeeError` is Shopee's own `error` code, when it answered with one. */
  constructor(readonly shopeeError?: string) {
    super('Shopee did not complete the request');
  }
}

export class ShopeeShopChangedError extends DomainError {
  readonly code = 'shopee_shop_changed';

  constructor() {
    super('The connected shop changed during the operation');
  }
}

export class ShopeeNotConnectedError extends DomainError {
  readonly code = 'shopee_not_connected';

  constructor() {
    super('Connect a Shopee shop first');
  }
}

export class ShopeeReconnectRequiredError extends DomainError {
  readonly code = 'shopee_reconnect_required';

  constructor() {
    super('The Shopee authorization expired; reconnect the shop');
  }
}

export class ShopeeCredentialNotFoundError extends DomainError {
  readonly code = 'shopee_not_connected';

  constructor() {
    super('There is no Shopee shop to refresh');
  }
}

export class ShopeeRefreshFailedError extends DomainError {
  readonly code = 'shopee_refresh_failed';

  constructor() {
    super('The Shopee token could not be refreshed');
  }
}
