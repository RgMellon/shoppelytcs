import { DomainError } from './domain.error';

export class InvalidQuestionPeriodError extends DomainError {
  readonly code = 'invalid_period';

  constructor() {
    super(
      'Send from and to together, from before to, to until yesterday, at most 90 days',
    );
  }
}

export class ModelUnavailableError extends DomainError {
  readonly code = 'model_unavailable';

  constructor() {
    super('The assistant did not answer');
  }
}

export class ModelNotConfiguredError extends DomainError {
  readonly code = 'model_not_configured';

  constructor() {
    super('The assistant is not configured');
  }
}

export class UnverifiedAnswerError extends DomainError {
  readonly code = 'unverified_answer';

  constructor() {
    super('The numbers of the answer could not be verified');
  }
}
