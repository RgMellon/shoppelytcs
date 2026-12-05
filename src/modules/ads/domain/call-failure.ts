export type CallFailure = 'unanswered' | 'refused' | 'unreadable';

const ASKS_TO_RETRY = [
  'ads_error_rate_limit',
  'error_auth',
  'too_many_requests',
];

export function isRejectedToken(shopeeError: string | undefined) {
  return shopeeError === 'invalid_acceess_token';
}

export function callFailure(shopeeError: string | undefined): CallFailure {
  if (!shopeeError || ASKS_TO_RETRY.includes(shopeeError)) return 'unanswered';
  return shopeeError === 'unexpected_response' ? 'unreadable' : 'refused';
}
