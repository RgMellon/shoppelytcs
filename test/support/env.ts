// Tests never read the real Shopee credentials: these win over the .env file.
Object.assign(process.env, {
  DATABASE_URL:
    'postgresql://shopeelytics:shopeelytics@localhost:5435/shopeelytics_test',
  JWT_SECRET: 'test-jwt-secret-with-at-least-32-chars',
  SHOPEE_STATE_SECRET: 'test-state-secret-with-at-least-32-chars',
  SHOPEE_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  SHOPEE_PARTNER_ID: '1000',
  SHOPEE_PARTNER_KEY: 'test-partner-key',
  SHOPEE_REDIRECT_URL: 'http://localhost:3001/callback',
  SHOPEE_API_BASE_URL: 'http://127.0.0.1:4599',
  TRUST_PROXY: '',
  CORS_ORIGINS: 'http://localhost:8080/',
  GEMINI_API_KEY: 'test-gemini-key',
  GEMINI_MODEL: '',
});
