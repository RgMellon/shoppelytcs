import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';

/** Format at rest: `v1:<iv>:<tag>:<ciphertext>`, each part in base64. */
export class TokenCipher {
  constructor(private readonly key: Buffer) {}

  encrypt(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return ['v1', ...[iv, cipher.getAuthTag(), data].map(toBase64)].join(':');
  }

  decrypt(stored: string): string {
    const [version, iv, tag, data] = stored.split(':');
    if (version !== 'v1') throw new Error('Unknown token format');
    const decipher = createDecipheriv(ALGORITHM, this.key, fromBase64(iv), {
      authTagLength: 16,
    });
    decipher.setAuthTag(fromBase64(tag));
    return Buffer.concat([
      decipher.update(fromBase64(data)),
      decipher.final(),
    ]).toString('utf8');
  }
}

const toBase64 = (value: Buffer) => value.toString('base64');
const fromBase64 = (value: string) => Buffer.from(value, 'base64');
