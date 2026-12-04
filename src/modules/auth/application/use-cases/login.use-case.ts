import { InvalidCredentialsError } from '../../../../common/errors/auth.errors';
import type {
  IssuedToken,
  PasswordHasher,
  TokenIssuer,
} from '../../domain/security';
import { fitsPasswordHash, normalizeEmail } from '../../domain/user.entity';
import type { UserRepository } from '../../domain/user.repository';

export class LoginUseCase {
  private decoyHash?: Promise<string>;

  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenIssuer,
  ) {}

  async execute(input: {
    email: string;
    password: string;
  }): Promise<IssuedToken> {
    const user = await this.users.findByEmail(normalizeEmail(input.email));
    // An unknown email still pays for a comparison, so timing does not reveal it.
    this.decoyHash ??= this.hasher.hash('decoy-password');
    const matches = await this.hasher.compare(
      input.password,
      user?.passwordHash ?? (await this.decoyHash),
    );
    if (!user || !matches || !fitsPasswordHash(input.password)) {
      throw new InvalidCredentialsError();
    }
    return this.tokens.issue(user.id);
  }
}
