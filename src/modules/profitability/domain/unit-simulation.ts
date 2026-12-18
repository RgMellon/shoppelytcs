import { breakEven } from './profit';
import { cents, ratio, reais } from './money';
import { TIERS, unitFeeCents } from './shopee-fee';

export interface UnitSimulationInput {
  price: number;
  unitCost: number;
  packagingCost: number;
  targetMarginPct: number;
}

export interface UnitSimulation {
  price: number;
  fee: number;
  unitCost: number;
  packagingCost: number;
  profitPerSale: number;
  marginPct: number | null;
  sellsAtLoss: boolean;
  breakEvenRoas: number | null;
  minPrice: number | null;
  targetMarginPct: number;
  targetRoas: number | null;
}

const SEARCH_WINDOW = 6;

export function simulateUnit(input: UnitSimulationInput): UnitSimulation {
  const priceCents = cents(input.price);
  const costCents = cents(input.unitCost) + cents(input.packagingCost);
  const feeCents = unitFeeCents(priceCents);
  const profitCents = priceCents - feeCents - costCents;
  const target = input.targetMarginPct;
  const afterTarget = profitCents * 100 - target * priceCents;
  const minPrice = minPriceCents(costCents, target);
  return {
    price: input.price,
    fee: reais(feeCents),
    unitCost: input.unitCost,
    packagingCost: input.packagingCost,
    profitPerSale: reais(profitCents),
    marginPct: ratio(profitCents, priceCents),
    sellsAtLoss: profitCents <= 0,
    breakEvenRoas: breakEven(priceCents, profitCents),
    minPrice: minPrice === null ? null : reais(minPrice),
    targetMarginPct: target,
    targetRoas: afterTarget > 0 ? ratio(priceCents * 100, afterTarget) : null,
  };
}

function minPriceCents(costCents: number, targetPct: number) {
  const tiers = [...TIERS].reverse();
  for (const [index, tier] of tiers.entries()) {
    const room = 100 - tier.percent - targetPct;
    if (room <= 0) continue;
    const end = tiers[index + 1]
      ? tiers[index + 1].fromCents - 1
      : Number.POSITIVE_INFINITY;
    const estimate = Math.floor(((costCents + tier.fixedCents) * 100) / room);
    const start = Math.max(tier.fromCents, 1, estimate - 2);
    const last = Math.min(end, start + SEARCH_WINDOW);
    for (let price = start; price <= last; price++) {
      const profit = price - unitFeeCents(price) - costCents;
      if (profit > 0 && profit * 100 >= targetPct * price) return price;
    }
  }
  return null;
}
