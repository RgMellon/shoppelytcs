import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { EmailAlreadyRegisteredError } from '../../../../common/errors/auth.errors';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import type { User } from '../../domain/user.entity';
import type { UserRepository } from '../../domain/user.repository';

@Injectable()
export class UserPrismaRepository implements UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async create(data: { email: string; passwordHash: string }): Promise<User> {
    try {
      return await this.prisma.user.create({ data });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new EmailAlreadyRegisteredError();
      }
      throw error;
    }
  }
}
