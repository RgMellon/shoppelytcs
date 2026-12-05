import { DAY_MS } from '../../../common/calendar/sao-paulo-calendar';
import { adTotals, campaignsOf, type AdTotals } from './ad-attribution';
import { cents, sum } from './money';
import { closedDays } from './period';
import type { ProductProfit } from './profit';
import { soldWithin } from './sales';
import type { CatalogProduct, DayRange, ShopData } from './shop-data';

const FIXED_DAYS = 30;
const TREND_DAYS = 7;
const TREND_MARGIN_PCT = 40;
const FRESH_STOCK_DAYS = 7;

export type Severity = 'critical' | 'warning' | 'info';

export interface Diagnosis {
  code:
    | 'ads_not_converting'
    | 'selling_at_loss'
    | 'ads_over_margin'
    | 'roas_below_break_even'
    | 'stale_stock'
    | 'missing_cost'
    | 'positive_trend';
  diagnosis: string;
  recommendation: string;
  severity: Severity;
}

export interface Evidence {
  profit: ProductProfit;
  product: CatalogProduct | undefined;
  data: ShopData;
  window: DayRange;
  isReliable: boolean;
  now: Date;
}

export function diagnose(evidence: Evidence): Diagnosis[] {
  return [
    adsNotConverting(evidence),
    sellingAtLoss(evidence),
    adsOverMargin(evidence),
    roasBelowBreakEven(evidence),
    staleStock(evidence),
    missingCost(evidence),
    positiveTrend(evidence),
  ].filter((found) => found !== null);
}

function adsNotConverting({ profit, data, isReliable, now }: Evidence) {
  const running = campaignsOf(data.ads.campaigns, profit.itemId).filter(
    (campaign) => campaign.isRunning,
  );
  const month = adTotals(running, closedDays(FIXED_DAYS, now));
  if (!isReliable || !month.expenseCents || month.directOrders) return null;
  return found(
    'ads_not_converting',
    'critical',
    'Campanha gastando sem converter',
    'Pause o anúncio deste produto',
  );
}

function sellingAtLoss({ profit }: Evidence) {
  if (!profit.units || profit.netProfit === null || profit.netProfit >= 0) {
    return null;
  }
  return found(
    'selling_at_loss',
    'critical',
    'Produto vendido com prejuízo',
    'Revise o preço ou reduza custos de produção',
  );
}

function adsOverMargin({ profit }: Evidence) {
  const contribution = contributionOf(profit);
  const ads = cents(profit.adsExpense);
  if (contribution === null || !ads || ads <= contribution) return null;
  return found(
    'ads_over_margin',
    'warning',
    'Gasto em ads maior que lucro de produção',
    'Reduza o orçamento de ads ou aumente o preço',
  );
}

function roasBelowBreakEven({ profit, data, window }: Evidence) {
  const contribution = contributionOf(profit);
  const revenue = cents(profit.revenue);
  const ads = adTotals(campaignsOf(data.ads.campaigns, profit.itemId), window);
  if (contribution === null || !revenue || !ads.expenseCents) return null;
  const below =
    contribution <= 0 ||
    BigInt(ads.directGmvCents) * BigInt(contribution) <
      BigInt(revenue) * BigInt(ads.expenseCents);
  if (!below) return null;
  return found(
    'roas_below_break_even',
    'warning',
    'ROAS abaixo do ponto de equilíbrio',
    'Cada venda via ad está gerando prejuízo',
  );
}

function staleStock({ profit, product, data, isReliable, now }: Evidence) {
  if (!isReliable || !product?.isActive || !product.syncedAt) return null;
  if (now.getTime() - product.syncedAt.getTime() > FRESH_STOCK_DAYS * DAY_MS) {
    return null;
  }
  const sold = soldWithin(data.sales.items, closedDays(FIXED_DAYS, now)).some(
    (item) => item.itemId === profit.itemId,
  );
  const stock = sum(
    product.variants.filter((variant) => variant.isActive),
    (variant) => variant.stockAvailable,
  );
  if (sold || stock <= 0) return null;
  return found(
    'stale_stock',
    'warning',
    'Produto sem vendas com estoque parado',
    'Revise o preço ou pause a produção',
  );
}

function missingCost({ profit }: Evidence) {
  if (profit.status !== 'no_data') return null;
  return found(
    'missing_cost',
    'warning',
    'Custo de produção não cadastrado',
    profit.missingVariantWarning
      ? 'Sincronize o catálogo; se a variação não existe mais na Shopee, o custo não pode ser cadastrado'
      : 'Cadastre os custos para habilitar a análise',
  );
}

function positiveTrend({ profit, data, isReliable, now }: Evidence) {
  if (!isReliable || !profit.units || profit.netProfit === null) return null;
  if (
    cents(profit.netProfit) * 100 <
    TREND_MARGIN_PCT * cents(profit.revenue)
  ) {
    return null;
  }
  const campaigns = campaignsOf(data.ads.campaigns, profit.itemId);
  const week = adTotals(campaigns, closedDays(TREND_DAYS, now));
  const month = adTotals(campaigns, closedDays(FIXED_DAYS, now));
  if (!isRising(week, month)) return null;
  return found(
    'positive_trend',
    'info',
    'Produto saudável com tendência positiva',
    'Candidato a aumentar investimento em ads',
  );
}

function isRising(recent: AdTotals, longer: AdTotals) {
  if (!recent.expenseCents || !longer.expenseCents) return false;
  return (
    BigInt(recent.directGmvCents) * BigInt(longer.expenseCents) >
    BigInt(longer.directGmvCents) * BigInt(recent.expenseCents)
  );
}

function contributionOf({ netProfit, adsExpense }: ProductProfit) {
  return netProfit === null ? null : cents(netProfit) + cents(adsExpense);
}

function found(
  code: Diagnosis['code'],
  severity: Severity,
  diagnosis: string,
  recommendation: string,
): Diagnosis {
  return { code, diagnosis, recommendation, severity };
}
