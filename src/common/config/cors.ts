export function corsOrigins(value: unknown): string[] {
  if (typeof value !== 'string') return [];
  return value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map(toOrigin);
}

function toOrigin(entry: string) {
  const url = URL.canParse(entry) ? new URL(entry) : null;
  const isWeb = url?.protocol === 'http:' || url?.protocol === 'https:';
  if (!url || !isWeb || url.href !== `${url.origin}/`) {
    throw new Error(`CORS_ORIGINS has an invalid origin: ${entry}`);
  }
  return url.origin;
}
