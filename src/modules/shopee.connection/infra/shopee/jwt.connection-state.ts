import type { JwtService } from '@nestjs/jwt';
import type { ConnectionState } from '../../domain/connection-state';

const TTL_SECONDS = 10 * 60;

/** Signed with its own secret, so a state is never a session and vice versa. */
export class JwtConnectionState implements ConnectionState {
  constructor(
    private readonly jwt: JwtService,
    private readonly secret: string,
  ) {}

  issue(userId: string) {
    return this.jwt.signAsync(
      { sub: userId },
      { secret: this.secret, algorithm: 'HS256', expiresIn: TTL_SECONDS },
    );
  }

  async belongsTo(state: string, userId: string) {
    try {
      const claims = await this.jwt.verifyAsync<{ sub?: string }>(state, {
        secret: this.secret,
        algorithms: ['HS256'],
      });
      return claims.sub === userId;
    } catch {
      return false;
    }
  }
}
