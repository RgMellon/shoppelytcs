import { validateEnv } from './env';

const valid = {
  JWT_SECRET: 'j'.repeat(32),
  SHOPEE_STATE_SECRET: 's'.repeat(32),
  SHOPEE_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
  SHOPEE_PARTNER_ID: '1',
  SHOPEE_PARTNER_KEY: 'key',
  SHOPEE_REDIRECT_URL: 'http://localhost:3001/callback',
  SHOPEE_API_BASE_URL: 'http://localhost:9999',
};

describe('validateEnv', () => {
  it('accepts a complete environment', () => {
    expect(validateEnv(valid)).toBe(valid);
  });

  it.each(Object.keys(valid))('names %s when it is missing', (name) => {
    expect(() => validateEnv({ ...valid, [name]: undefined })).toThrow(name);
  });

  it.each(['JWT_SECRET', 'SHOPEE_STATE_SECRET'])(
    'rejects %s with 31 characters',
    (name) => {
      expect(() => validateEnv({ ...valid, [name]: 'x'.repeat(31) })).toThrow(
        name,
      );
    },
  );

  it('rejects an invalid CORS origin', () => {
    expect(() => validateEnv({ ...valid, CORS_ORIGINS: '*' })).toThrow(
      'CORS_ORIGINS',
    );
  });

  it('rejects equal secrets', () => {
    expect(() =>
      validateEnv({ ...valid, SHOPEE_STATE_SECRET: valid.JWT_SECRET }),
    ).toThrow('SHOPEE_STATE_SECRET');
  });

  it('rejects an encryption key that is not 32 bytes', () => {
    expect(() =>
      validateEnv({
        ...valid,
        SHOPEE_TOKEN_ENCRYPTION_KEY: Buffer.alloc(31).toString('base64'),
      }),
    ).toThrow('SHOPEE_TOKEN_ENCRYPTION_KEY');
  });
});
