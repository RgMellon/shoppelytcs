import { DomainError } from './domain.error';

export class OrderNotFoundError extends DomainError {
  readonly code = 'order_not_found';

  constructor() {
    super('Order not found');
  }
}
