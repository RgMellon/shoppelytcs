import type { User } from './user.entity';

export const USER_REPOSITORY = Symbol('USER_REPOSITORY');

export interface UserRepository {
  findByEmail(email: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  /** Throws EmailAlreadyRegisteredError when the email is taken. */
  create(data: { email: string; passwordHash: string }): Promise<User>;
}
