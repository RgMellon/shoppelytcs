import { DomainError } from './domain.error';

export class EmailAlreadyRegisteredError extends DomainError {
  readonly code = 'email_already_registered';

  constructor() {
    super('Email already registered');
  }
}

export class InvalidCredentialsError extends DomainError {
  readonly code = 'invalid_credentials';

  constructor() {
    super('Invalid email or password');
  }
}

export class InvalidPasswordError extends DomainError {
  readonly code = 'invalid_password';

  constructor() {
    super('Password must have at least 8 characters and at most 72 bytes');
  }
}
