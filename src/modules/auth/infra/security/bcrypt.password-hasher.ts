import { compare, hash } from 'bcrypt';
import type { PasswordHasher } from '../../domain/security';

const COST = 12;

export class BcryptPasswordHasher implements PasswordHasher {
  hash(password: string) {
    return hash(password, COST);
  }

  compare(password: string, passwordHash: string) {
    return compare(password, passwordHash);
  }
}
