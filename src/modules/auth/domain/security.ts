export const PASSWORD_HASHER = Symbol('PASSWORD_HASHER');
export const TOKEN_ISSUER = Symbol('TOKEN_ISSUER');

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  compare(password: string, hash: string): Promise<boolean>;
}

export interface IssuedToken {
  accessToken: string;
  expiresIn: number;
}

export interface TokenIssuer {
  issue(userId: string): Promise<IssuedToken>;
}
