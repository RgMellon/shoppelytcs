import { Logger } from '@nestjs/common';
import { Prisma, type ShopeeCredential as Row } from '@prisma/client';
import {
  DifferentShopNotSupportedError,
  ShopAlreadyConnectedError,
} from '../../../../common/errors/shopee.errors';
import type { PrismaService } from '../../../../common/prisma/prisma.service';
import type { ShopeeCredential } from '../../domain/shopee-credential.entity';
import type {
  Locked,
  ShopeeCredentialRepository,
} from '../../domain/shopee-credential.repository';
import type { TokenCipher } from './token-cipher';

// Longer than a Shopee call: Prisma's 5s default would drop a freshly rotated pair.
const TRANSACTION = { timeout: 30_000, maxWait: 15_000 };

export class ShopeeCredentialPrismaRepository implements ShopeeCredentialRepository {
  private readonly logger = new Logger(ShopeeCredentialPrismaRepository.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: TokenCipher,
  ) {}

  async findByUserId(userId: string): Promise<ShopeeCredential | null> {
    const row = await this.prisma.shopeeCredential.findUnique({
      where: { userId },
    });
    return row && this.toEntity(row);
  }

  listShops() {
    return this.prisma.shopeeCredential.findMany({
      select: { userId: true, shopId: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  listExpiringBefore(limit: Date) {
    return this.prisma.shopeeCredential.findMany({
      where: { expiresAt: { lt: limit } },
      select: { userId: true, expiresAt: true, refreshFailedAt: true },
      orderBy: { expiresAt: 'asc' },
    });
  }

  withLock<T>(
    userId: string,
    work: (credential: ShopeeCredential | null) => Promise<Locked<T>>,
  ): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, userId);
      const row = await tx.shopeeCredential.findUnique({ where: { userId } });
      const { save, result } = await work(row && this.toEntity(row));
      if (save) {
        await tx.shopeeCredential.update({
          where: { userId },
          data: this.toRow(save),
        });
      }
      return result;
    }, TRANSACTION);
  }

  async connect(credential: ShopeeCredential, retried = false): Promise<void> {
    const { userId, shopId } = credential;
    const data = this.toRow(credential);
    try {
      await this.prisma.$transaction(async (tx) => {
        await this.lock(tx, userId);
        const mine = await tx.shopeeCredential.findUnique({
          where: { userId },
        });
        if (mine && mine.shopId !== shopId) {
          throw new DifferentShopNotSupportedError();
        }
        await tx.shopeeCredential.deleteMany({
          where: { shopId, userId: { not: userId } },
        });
        if (mine) {
          await tx.shopeeCredential.update({ where: { userId }, data });
        } else {
          await tx.shopeeCredential.create({ data: { userId, ...data } });
        }
      }, TRANSACTION);
    } catch (error) {
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== 'P2002'
      ) {
        throw error;
      }
      // Another account won the race for the shop.
      if (String(error.meta?.target).includes('shop')) {
        throw new ShopAlreadyConnectedError();
      }
      // This user created their row meanwhile: look at it again.
      if (retried) throw error;
      return this.connect(credential, true);
    }
  }

  private lock(tx: Prisma.TransactionClient, userId: string) {
    return tx.$queryRaw`SELECT id FROM shopee_credentials WHERE user_id = ${userId}::uuid FOR UPDATE`;
  }

  private toRow(credential: ShopeeCredential) {
    return {
      shopId: credential.shopId,
      accessToken: this.cipher.encrypt(credential.accessToken),
      refreshToken: this.cipher.encrypt(credential.refreshToken),
      expiresAt: credential.expiresAt,
      refreshFailedAt: credential.refreshFailedAt,
    };
  }

  private toEntity(row: Row): ShopeeCredential {
    return {
      userId: row.userId,
      shopId: row.shopId,
      ...this.readTokens(row),
      expiresAt: row.expiresAt,
      refreshFailedAt: row.refreshFailedAt,
    };
  }

  private readTokens(row: Row) {
    try {
      return {
        accessToken: this.cipher.decrypt(row.accessToken),
        refreshToken: this.cipher.decrypt(row.refreshToken),
      };
    } catch {
      // The row stays as it is: restoring the right key recovers the tokens.
      this.logger.warn(`Unreadable Shopee tokens for user ${row.userId}`);
      return { accessToken: '', refreshToken: '', tokensUnreadable: true };
    }
  }
}
