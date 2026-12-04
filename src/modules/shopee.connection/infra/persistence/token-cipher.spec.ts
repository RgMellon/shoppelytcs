import { TokenCipher } from './token-cipher';

describe('TokenCipher', () => {
  const cipher = new TokenCipher(Buffer.alloc(32, 1));

  it('round trips without keeping the plain value', () => {
    const stored = cipher.encrypt('secret-token');

    expect(stored).toMatch(/^v1:[^:]+:[^:]+:[^:]+$/);
    expect(stored).not.toContain('secret-token');
    expect(cipher.decrypt(stored)).toBe('secret-token');
  });

  it('refuses a tampered value and another key', () => {
    const stored = cipher.encrypt('secret-token');
    const [v, iv, tag] = stored.split(':');

    expect(() => cipher.decrypt(`${v}:${iv}:${tag}:AAAA`)).toThrow();
    expect(() =>
      new TokenCipher(Buffer.alloc(32, 2)).decrypt(stored),
    ).toThrow();
  });
});
