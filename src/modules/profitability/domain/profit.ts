import type { AdTotals } from './ad-attribution';
import { cents, ratio, reais, sum } from './money';
import type { VariantSales } from './sales';
import type { CatalogProduct, CatalogVariant, UnitCost } from './shop-data';

export const STATES = [
  'healthy',
  'warning',
  'loss',
  'no_data',
  'no_sales',
] as const;

export type ProductState = (typeof STATES)[number];

const HEALTHY_MARGIN_PCT = 20;

export interface VariantProfit {
  modelId: string;
  name: string | null;
  inCatalog: boolean;
  isActive: boolean;
  units: number;
  revenue: number;
  productionCost: number | null;
  shopeeFee: number | null;
  contributionProfit: number | null;
  contributionMarginPct: number | null;
  breakEvenRoas: number | null;
}

export interface MissingCost {
  modelId: string;
  name: string | null;
  inCatalog: boolean;
}

export interface ComboItem {
  modelId: string;
  name: string | null;
  units: number;
}

export interface ProductProfit {
  itemId: string;
  name: string | null;
  status: ProductState;
  units: number;
  revenue: number;
  productionCost: number | null;
  shopeeFee: number | null;
  adsExpense: number;
  netProfit: number | null;
  marginPct: number | null;
  roas: number | null;
  breakEvenRoas: number | null;
  missingCosts: MissingCost[];
  missingVariantWarning: boolean;
  comboItems: ComboItem[];
  variants: VariantProfit[];
}

export function productProfit(
  itemId: string,
  name: string | null,
  product: CatalogProduct | undefined,
  sales: VariantSales[],
  ads: AdTotals,
): ProductProfit {
  const lines = variantLines(product, sales);
  const missingCosts = lines
    .filter((line) => !line.cost)
    .map(({ modelId, name, inCatalog }) => ({ modelId, name, inCatalog }));
  const known = !!product && !missingCosts.length;
  const variants = lines.map(toVariantProfit);
  const units = sum(variants, (variant) => variant.units);
  const revenue = sum(variants, (variant) => cents(variant.revenue));
  const production = known
    ? sum(variants, (variant) => cents(variant.productionCost!))
    : null;
  const fee = known
    ? sum(variants, (variant) => cents(variant.shopeeFee!))
    : null;
  const contribution = known ? revenue - production! - fee! : null;
  const profit = known ? contribution! - ads.expenseCents : null;
  return {
    itemId,
    name,
    status: stateOf(units, revenue, profit, ads.expenseCents),
    units,
    revenue: reais(revenue),
    productionCost: optional(production),
    shopeeFee: optional(fee),
    adsExpense: reais(ads.expenseCents),
    netProfit: optional(profit),
    marginPct: profit === null ? null : ratio(profit, revenue),
    roas: ratio(ads.directGmvCents, ads.expenseCents),
    breakEvenRoas: breakEven(revenue, contribution),
    missingCosts,
    missingVariantWarning: !product || lines.some((line) => !line.inCatalog),
    comboItems: lines
      .filter((line) => line.freeUnits)
      .map(({ modelId, name, freeUnits }) => ({
        modelId,
        name,
        units: freeUnits,
      })),
    variants,
  };
}

interface Line {
  modelId: string;
  name: string | null;
  inCatalog: boolean;
  isActive: boolean;
  cost: UnitCost | null;
  units: number;
  revenueCents: number;
  freeUnits: number;
  feeCents: number;
}

function variantLines(
  product: CatalogProduct | undefined,
  sales: VariantSales[],
): Line[] {
  const sold = new Map(sales.map((line) => [line.modelId, line]));
  const listed = (product?.variants ?? []).filter(
    (variant) => variant.isActive || sold.has(variant.modelId),
  );
  const catalogued = new Set(listed.map((variant) => variant.modelId));
  const unknown = sales.filter((line) => !catalogued.has(line.modelId));
  return [
    ...listed.map((variant) => line(variant, sold.get(variant.modelId))),
    ...unknown.map((sale) => ({
      ...sale,
      inCatalog: false,
      isActive: false,
      cost: null,
    })),
  ].sort((a, b) => (BigInt(a.modelId) < BigInt(b.modelId) ? -1 : 1));
}

function line(variant: CatalogVariant, sales?: VariantSales): Line {
  return {
    modelId: variant.modelId,
    name: variant.name,
    inCatalog: true,
    isActive: variant.isActive,
    cost: variant.cost,
    units: sales?.units ?? 0,
    revenueCents: sales?.revenueCents ?? 0,
    freeUnits: sales?.freeUnits ?? 0,
    feeCents: sales?.feeCents ?? 0,
  };
}

function toVariantProfit(line: Line): VariantProfit {
  const { cost, units, revenueCents } = line;
  const production = cost
    ? (cents(cost.filamentCost) +
        cents(cost.energyCost) +
        cents(cost.packagingCost) +
        cents(cost.failureReserve)) *
      units
    : null;
  const fee = cost ? line.feeCents : null;
  const contribution = cost ? revenueCents - production! - fee! : null;
  return {
    modelId: line.modelId,
    name: line.name,
    inCatalog: line.inCatalog,
    isActive: line.isActive,
    units,
    revenue: reais(revenueCents),
    productionCost: optional(production),
    shopeeFee: optional(fee),
    contributionProfit: optional(contribution),
    contributionMarginPct:
      contribution === null ? null : ratio(contribution, revenueCents),
    breakEvenRoas: breakEven(revenueCents, contribution),
  };
}

function stateOf(
  units: number,
  revenue: number,
  profit: number | null,
  adsExpense: number,
): ProductState {
  if (profit === null) return 'no_data';
  if (!units) return adsExpense > 0 ? 'loss' : 'no_sales';
  if (profit * 100 >= HEALTHY_MARGIN_PCT * revenue) return 'healthy';
  return profit >= 0 ? 'warning' : 'loss';
}

function breakEven(revenue: number, contribution: number | null) {
  return contribution !== null && contribution > 0
    ? ratio(revenue, contribution)
    : null;
}

function optional(amountInCents: number | null) {
  return amountInCents === null ? null : reais(amountInCents);
}
