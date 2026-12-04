import { DomainError } from './domain.error';

export class ProductNotFoundError extends DomainError {
  readonly code = 'product_not_found';

  constructor() {
    super('Product not found');
  }
}
