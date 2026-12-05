import { corsOrigins } from './cors';

const REQUIRED = [
  'SHOPEE_PARTNER_ID',
  'SHOPEE_PARTNER_KEY',
  'SHOPEE_REDIRECT_URL',
  'SHOPEE_API_BASE_URL',
] as const;

const SECRETS = ['JWT_SECRET', 'SHOPEE_STATE_SECRET'] as const;

export function validateEnv(
  env: Record<string, unknown>,
): Record<string, unknown> {
  const read = (name: string) => {
    const value = env[name];
    return typeof value === 'string' ? value.trim() : '';
  };

  for (const name of SECRETS) {
    if (read(name).length < 32) {
      throw new Error(`${name} must be set with at least 32 characters`);
    }
  }
  if (read('JWT_SECRET') === read('SHOPEE_STATE_SECRET')) {
    throw new Error('SHOPEE_STATE_SECRET must differ from JWT_SECRET');
  }
  if (
    Buffer.from(read('SHOPEE_TOKEN_ENCRYPTION_KEY'), 'base64').length !== 32
  ) {
    throw new Error('SHOPEE_TOKEN_ENCRYPTION_KEY must be 32 bytes in base64');
  }
  for (const name of REQUIRED) {
    if (!read(name)) throw new Error(`${name} must be set`);
  }
  corsOrigins(env.CORS_ORIGINS);
  return env;
}
