import { Logger, Module, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CheckSyncAccessUseCase } from './application/use-cases/check-sync-access.use-case';
import { ConnectShopUseCase } from './application/use-cases/connect-shop.use-case';
import { ConnectedShopQuery } from './application/connected-shop.query';
import { ShopeeShopGateway } from './application/shopee-shop.gateway';
import { GetAuthorizationUrlUseCase } from './application/use-cases/get-authorization-url.use-case';
import { GetConnectionStatusUseCase } from './application/use-cases/get-connection-status.use-case';
import { RefreshCredentialUseCase } from './application/use-cases/refresh-credential.use-case';
import { RefreshDueCredentialsUseCase } from './application/use-cases/refresh-due-credentials.use-case';
import {
  CONNECTION_STATE,
  type ConnectionState,
} from './domain/connection-state';
import {
  SHOPEE_CREDENTIAL_REPOSITORY,
  type ShopeeCredentialRepository,
} from './domain/shopee-credential.repository';
import { SHOPEE_API, type ShopeeApi } from './domain/shopee.api';
import { ShopeeCredentialPrismaRepository } from './infra/persistence/shopee-credential.prisma.repository';
import { TokenCipher } from './infra/persistence/token-cipher';
import { JwtConnectionState } from './infra/shopee/jwt.connection-state';
import { RefreshDueScheduler } from './infra/scheduling/refresh-due.scheduler';
import { ShopeeHttpApi } from './infra/shopee/shopee.http-api';
import { ShopeeAuthGuard } from './interface/shopee-auth.guard';
import { ShopeeConnectionController } from './interface/shopee-connection.controller';

@Module({
  imports: [JwtModule.register({})],
  controllers: [ShopeeConnectionController],
  exports: [
    ShopeeAuthGuard,
    CheckSyncAccessUseCase,
    ShopeeShopGateway,
    ConnectedShopQuery,
  ],
  providers: [
    ShopeeAuthGuard,
    RefreshDueScheduler,
    {
      provide: ConnectedShopQuery,
      inject: [SHOPEE_CREDENTIAL_REPOSITORY],
      useFactory: (credentials: ShopeeCredentialRepository) =>
        new ConnectedShopQuery(credentials),
    },
    {
      provide: RefreshDueCredentialsUseCase,
      inject: [SHOPEE_CREDENTIAL_REPOSITORY, RefreshCredentialUseCase],
      useFactory: (
        credentials: ShopeeCredentialRepository,
        refresh: RefreshCredentialUseCase,
      ) => {
        const logger = new Logger(RefreshDueCredentialsUseCase.name);
        return new RefreshDueCredentialsUseCase(
          credentials,
          refresh,
          (userId, error) =>
            logger.warn(`Refresh failed for user ${userId}: ${String(error)}`),
        );
      },
    },
    {
      provide: ShopeeShopGateway,
      inject: [
        SHOPEE_CREDENTIAL_REPOSITORY,
        SHOPEE_API,
        RefreshCredentialUseCase,
      ],
      useFactory: (
        credentials: ShopeeCredentialRepository,
        api: ShopeeApi,
        refresh: RefreshCredentialUseCase,
      ) => new ShopeeShopGateway(credentials, api, refresh),
    },
    {
      provide: RefreshCredentialUseCase,
      inject: [SHOPEE_CREDENTIAL_REPOSITORY, SHOPEE_API],
      useFactory: (credentials: ShopeeCredentialRepository, api: ShopeeApi) =>
        new RefreshCredentialUseCase(credentials, api),
    },
    {
      provide: CheckSyncAccessUseCase,
      inject: [SHOPEE_CREDENTIAL_REPOSITORY],
      useFactory: (credentials: ShopeeCredentialRepository) =>
        new CheckSyncAccessUseCase(credentials),
    },
    {
      provide: SHOPEE_CREDENTIAL_REPOSITORY,
      inject: [PrismaService, ConfigService],
      useFactory: (prisma: PrismaService, config: ConfigService) =>
        new ShopeeCredentialPrismaRepository(
          prisma,
          new TokenCipher(
            Buffer.from(
              config.getOrThrow<string>('SHOPEE_TOKEN_ENCRYPTION_KEY'),
              'base64',
            ),
          ),
        ),
    },
    {
      provide: SHOPEE_API,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new ShopeeHttpApi({
          baseUrl: config.getOrThrow('SHOPEE_API_BASE_URL'),
          partnerId: config.getOrThrow('SHOPEE_PARTNER_ID'),
          partnerKey: config.getOrThrow('SHOPEE_PARTNER_KEY'),
        }),
    },
    {
      provide: CONNECTION_STATE,
      inject: [JwtService, ConfigService],
      useFactory: (jwt: JwtService, config: ConfigService) =>
        new JwtConnectionState(jwt, config.getOrThrow('SHOPEE_STATE_SECRET')),
    },
    {
      provide: GetAuthorizationUrlUseCase,
      inject: [SHOPEE_API, CONNECTION_STATE, ConfigService],
      useFactory: (
        api: ShopeeApi,
        state: ConnectionState,
        config: ConfigService,
      ) =>
        new GetAuthorizationUrlUseCase(
          api,
          state,
          config.getOrThrow('SHOPEE_REDIRECT_URL'),
        ),
    },
    {
      provide: ConnectShopUseCase,
      inject: [SHOPEE_CREDENTIAL_REPOSITORY, SHOPEE_API, CONNECTION_STATE],
      useFactory: (
        credentials: ShopeeCredentialRepository,
        api: ShopeeApi,
        state: ConnectionState,
      ) => new ConnectShopUseCase(credentials, api, state),
    },
    {
      provide: GetConnectionStatusUseCase,
      inject: [SHOPEE_CREDENTIAL_REPOSITORY],
      useFactory: (credentials: ShopeeCredentialRepository) =>
        new GetConnectionStatusUseCase(credentials),
    },
  ],
})
export class ShopeeConnectionModule implements OnModuleDestroy {
  constructor(private readonly refreshCredential: RefreshCredentialUseCase) {}

  /** A rotated pair must reach the database before the process leaves. */
  onModuleDestroy() {
    return this.refreshCredential.shutdown();
  }
}
