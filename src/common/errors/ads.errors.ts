import { DomainError } from './domain.error';

export class CampaignNotFoundError extends DomainError {
  readonly code = 'campaign_not_found';

  constructor() {
    super('Campaign not found');
  }
}
