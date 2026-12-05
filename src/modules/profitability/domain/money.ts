export function cents(amount: number) {
  return Math.round(amount * 100);
}

export function reais(amountInCents: number) {
  return amountInCents / 100;
}

export function ratio(value: number, divisor: number) {
  return divisor ? Math.round((value * 10_000) / divisor) / 10_000 : null;
}

export function sum<T>(items: T[], read: (item: T) => number) {
  return items.reduce((total, item) => total + read(item), 0);
}

export function feeCents(revenueCents: number, feePct: number) {
  const basisPoints = Math.round(feePct * 10_000);
  return Math.floor((2 * revenueCents * basisPoints + 10_000) / 20_000);
}
