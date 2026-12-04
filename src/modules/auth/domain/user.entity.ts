export interface User {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: Date;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** bcrypt ignores everything past byte 72, so a longer password never fits. */
export function fitsPasswordHash(password: string): boolean {
  return new TextEncoder().encode(password).length <= 72;
}

export function isAcceptablePassword(password: string): boolean {
  return [...password].length >= 8 && fitsPasswordHash(password);
}
