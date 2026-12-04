import { DomainError } from './domain.error';

export class SyncAlreadyRunningError extends DomainError {
  readonly code = 'sync_already_running';

  constructor() {
    super('A sync is already running for this account');
  }
}
