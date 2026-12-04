import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { TokenIssuer } from '../../domain/security';

export const SESSION_TTL_SECONDS = 24 * 60 * 60;

@Injectable()
export class JwtTokenIssuer implements TokenIssuer {
  constructor(private readonly jwt: JwtService) {}

  async issue(userId: string) {
    return {
      accessToken: await this.jwt.signAsync({ sub: userId }),
      expiresIn: SESSION_TTL_SECONDS,
    };
  }
}
