import {
  EmailAlreadyRegisteredError,
  InvalidPasswordError,
} from '../../../../common/errors/auth.errors';
import type { PasswordHasher } from '../../domain/security';
import {
  isAcceptablePassword,
  normalizeEmail,
  type User,
} from '../../domain/user.entity';
import type { UserRepository } from '../../domain/user.repository';

export class RegisterUserUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
  ) {}

  async execute(input: { email: string; password: string }): Promise<User> {
    if (!isAcceptablePassword(input.password)) throw new InvalidPasswordError();
    const email = normalizeEmail(input.email);
    if (await this.users.findByEmail(email)) {
      throw new EmailAlreadyRegisteredError();
    }
    const passwordHash = await this.hasher.hash(input.password);
    return this.users.create({ email, passwordHash });
  }
}
