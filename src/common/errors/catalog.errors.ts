import { DomainError } from './domain.error';

export class ProductNotFoundError extends DomainError {
  readonly code = 'product_not_found';

  constructor() {
    super('Product not found');
  }
}

export class VariantNotFoundError extends DomainError {
  readonly code = 'variant_not_found';

  constructor() {
    super('Variant not found');
  }
}

export class ProductCostNotFoundError extends DomainError {
  readonly code = 'product_cost_not_found';

  constructor() {
    super('This variant has no cost registered');
  }
}

export class EmptyCostError extends DomainError {
  readonly code = 'empty_cost';

  constructor() {
    super('Send at least one cost field');
  }
}

export class IncompleteFilamentError extends DomainError {
  readonly code = 'incomplete_filament';

  constructor() {
    super('Send filamentGrams and filamentPricePerKg together');
  }
}
