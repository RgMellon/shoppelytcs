export const TIERS = [
  { fromCents: 20_000, percent: 14, fixedCents: 2_600 },
  { fromCents: 10_000, percent: 14, fixedCents: 2_000 },
  { fromCents: 8_000, percent: 14, fixedCents: 1_600 },
  { fromCents: 0, percent: 20, fixedCents: 450 },
];

export function feeTier(priceCents: number) {
  return TIERS.find((tier) => priceCents >= tier.fromCents)!;
}

export function unitFeeCents(priceCents: number) {
  if (!priceCents) return 0;
  const { percent, fixedCents } = feeTier(priceCents);
  return Math.floor((priceCents * percent + 50) / 100) + fixedCents;
}
