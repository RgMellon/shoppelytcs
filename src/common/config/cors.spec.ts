import { corsOrigins } from './cors';

describe('corsOrigins', () => {
  it.each([undefined, '', ' , '])('allows no origin for %p', (value) => {
    expect(corsOrigins(value)).toEqual([]);
  });

  it('drops the trailing slash a browser never sends', () => {
    expect(corsOrigins('http://localhost:8080/')).toEqual([
      'http://localhost:8080',
    ]);
  });

  it('reads a comma separated list', () => {
    expect(corsOrigins('http://localhost:8080, https://app.loja.com')).toEqual([
      'http://localhost:8080',
      'https://app.loja.com',
    ]);
  });

  it.each([
    '*',
    'localhost:8080',
    'ftp://loja.com',
    'http://localhost:8080/app',
    'http://localhost:8080?a=1',
  ])('rejects %p', (value) => {
    expect(() => corsOrigins(value)).toThrow('CORS_ORIGINS');
  });
});
