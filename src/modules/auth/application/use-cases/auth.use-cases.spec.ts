import {
  EmailAlreadyRegisteredError,
  InvalidCredentialsError,
  InvalidPasswordError,
} from '../../../../common/errors/auth.errors';
import type { PasswordHasher, TokenIssuer } from '../../domain/security';
import type { User } from '../../domain/user.entity';
import type { UserRepository } from '../../domain/user.repository';
import { LoginUseCase } from './login.use-case';
import { RegisterUserUseCase } from './register-user.use-case';

class InMemoryUsers implements UserRepository {
  readonly rows: User[] = [];
  findByEmail(email: string) {
    return Promise.resolve(this.rows.find((u) => u.email === email) ?? null);
  }
  findById(id: string) {
    return Promise.resolve(this.rows.find((u) => u.id === id) ?? null);
  }
  create(data: { email: string; passwordHash: string }) {
    const user = { id: `u${this.rows.length}`, createdAt: new Date(), ...data };
    this.rows.push(user);
    return Promise.resolve(user);
  }
}

const hasher: PasswordHasher = {
  hash: (password) => Promise.resolve(`hashed:${password}`),
  compare: (password, hash) => Promise.resolve(hash === `hashed:${password}`),
};
const tokens: TokenIssuer = {
  issue: (userId) =>
    Promise.resolve({ accessToken: `jwt:${userId}`, expiresIn: 86400 }),
};

describe('auth use cases', () => {
  let users: InMemoryUsers;
  let register: RegisterUserUseCase;
  let login: LoginUseCase;

  beforeEach(() => {
    users = new InMemoryUsers();
    register = new RegisterUserUseCase(users, hasher);
    login = new LoginUseCase(users, hasher, tokens);
  });

  it('stores the email normalized and only the hash', async () => {
    await register.execute({ email: '  Ana@Loja.com ', password: '12345678' });

    expect(users.rows[0].email).toBe('ana@loja.com');
    expect(users.rows[0].passwordHash).toBe('hashed:12345678');
    expect(Object.values(users.rows[0])).not.toContain('12345678');
  });

  it.each([
    ['7 characters', '1234567'],
    ['73 bytes', 'a'.repeat(73)],
    ['74 bytes in 37 characters', 'é'.repeat(37)],
  ])('rejects a password with %s', async (_, password) => {
    await expect(
      register.execute({ email: 'a@b.com', password }),
    ).rejects.toThrow(InvalidPasswordError);
  });

  it('accepts a password with 72 bytes', async () => {
    await register.execute({ email: 'a@b.com', password: 'a'.repeat(72) });
    expect(users.rows).toHaveLength(1);
  });

  it('rejects the same email in another case', async () => {
    await register.execute({ email: 'a@b.com', password: '12345678' });
    await expect(
      register.execute({ email: ' A@B.COM ', password: '12345678' }),
    ).rejects.toThrow(EmailAlreadyRegisteredError);
  });

  it('logs in with the right password', async () => {
    await register.execute({ email: 'a@b.com', password: '12345678' });
    await expect(
      login.execute({ email: 'A@b.com', password: '12345678' }),
    ).resolves.toEqual({ accessToken: 'jwt:u0', expiresIn: 86400 });
  });

  it.each([
    ['unknown email', 'x@b.com', '12345678'],
    ['wrong password', 'a@b.com', '87654321'],
    ['the decoy password on an unknown email', 'x@b.com', 'decoy-password'],
  ])('refuses %s the same way', async (_, email, password) => {
    await register.execute({ email: 'a@b.com', password: '12345678' });
    await expect(login.execute({ email, password })).rejects.toThrow(
      InvalidCredentialsError,
    );
  });
});
