import { ShopeeRequestFailedError } from '../errors/shopee.errors';

export type Payload = Record<string, unknown>;

export function record(value: unknown): Payload {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    malformed();
  }
  return value as Payload;
}

export function records(value: unknown): Payload[] {
  if (!Array.isArray(value)) malformed();
  return (value as unknown[]).map(record);
}

export function optionalNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function integer(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) malformed();
  return value as number;
}

export function flag(value: unknown): boolean {
  return typeof value === 'boolean' ? value : malformed();
}

export function text(value: unknown): string {
  return optionalText(value) ?? malformed();
}

export function optionalText(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}

function malformed(): never {
  throw new ShopeeRequestFailedError('unexpected_response');
}
