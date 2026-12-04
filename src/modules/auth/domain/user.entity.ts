export interface User {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: Date;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isAcceptablePassword(password: string): boolean {
  return (
    [...password].length >= 8 && new TextEncoder().encode(password).length <= 72
  );
}
