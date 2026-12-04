import { DomainError } from './domain.error';

export class InvalidDateRangeError extends DomainError {
  readonly code = 'invalid_date_range';

  constructor() {
    super('from must not be after to');
  }
}

export class OrderNotFoundError extends DomainError {
  readonly code = 'order_not_found';

  constructor() {
    super('Order not found');
  }
}
