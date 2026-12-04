import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { LoginUseCase } from './application/use-cases/login.use-case';
import { RegisterUserUseCase } from './application/use-cases/register-user.use-case';
import {
  PASSWORD_HASHER,
  TOKEN_ISSUER,
  type PasswordHasher,
  type TokenIssuer,
} from './domain/security';
import { USER_REPOSITORY, type UserRepository } from './domain/user.repository';
import { UserPrismaRepository } from './infra/persistence/user.prisma.repository';
import { BcryptPasswordHasher } from './infra/security/bcrypt.password-hasher';
import { JwtAuthGuard } from './infra/security/jwt-auth.guard';
import {
  JwtTokenIssuer,
  SESSION_TTL_SECONDS,
} from './infra/security/jwt.token-issuer';
import { JwtStrategy } from './infra/security/jwt.strategy';
import { AuthController } from './interface/auth.controller';

@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { algorithm: 'HS256', expiresIn: SESSION_TTL_SECONDS },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    UserPrismaRepository,
    JwtStrategy,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: USER_REPOSITORY, useExisting: UserPrismaRepository },
    { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
    { provide: TOKEN_ISSUER, useClass: JwtTokenIssuer },
    {
      provide: RegisterUserUseCase,
      inject: [USER_REPOSITORY, PASSWORD_HASHER],
      useFactory: (users: UserRepository, hasher: PasswordHasher) =>
        new RegisterUserUseCase(users, hasher),
    },
    {
      provide: LoginUseCase,
      inject: [USER_REPOSITORY, PASSWORD_HASHER, TOKEN_ISSUER],
      useFactory: (
        users: UserRepository,
        hasher: PasswordHasher,
        tokens: TokenIssuer,
      ) => new LoginUseCase(users, hasher, tokens),
    },
  ],
})
export class AuthModule {}
