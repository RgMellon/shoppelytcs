import type { ToolDeclaration } from './chat-model';
import { count, fullDay, money, percentage } from './format';
import { lengthOf, MAX_DAYS, type Period } from './period';
import type {
  Completeness,
  MissingReason,
  ProfitLine,
  SalesAndProfit,
} from './product-figures';

const REASONS: Record<MissingReason, string> = {
  orders_not_synced: 'os pedidos não estão sincronizados em todo o período',
  ads_not_synced: 'o ads não está sincronizado em todo o período',
  orders_failed: 'há pedidos que falharam na sincronização',
  free_items: 'há itens vendidos com preço zero (combo)',
  missing_cost: 'falta cadastrar o custo de alguma variação',
  missing_price: 'alguma variação está sem preço no catálogo',
};

const DATES = {
  type: 'object',
  properties: {
    from: {
      type: 'string',
      description: `Primeiro dia, AAAA-MM-DD. Envie com "to", só se o lojista pediu um período. Até ${MAX_DAYS} dias.`,
    },
    to: { type: 'string', description: 'Último dia, AAAA-MM-DD, até ontem.' },
  },
};

export const TOOLS: ToolDeclaration[] = [
  {
    name: 'sales_and_profit',
    description:
      'Vendas, receita, taxa da Shopee, custo de produção, ads, lucro e margem do produto, por variação e no total, e o ads da loja inteira.',
    parameters: DATES,
  },
];

export function periodView(period: Period) {
  return {
    from: fullDay(period.from),
    to: fullDay(period.to),
    days: count(lengthOf(period)),
  };
}

export function salesView(figures: SalesAndProfit) {
  return {
    ...status(figures),
    variants: figures.variants.map(({ name, feeTiers, ...line }) => ({
      name,
      feeTiers: feeTiers.map(
        (tier) => `${count(tier.percent)}% + ${money(tier.fixed)}`,
      ),
      ...lineView(line),
    })),
    total: lineView(figures.total),
    adsSplit:
      'estimativa: o ads do produto foi rateado entre as variações pelas unidades vendidas',
    adsWithoutSales: figures.adsWithoutSales,
    shopAds: money(figures.shopAds),
    productAds: money(figures.productAds),
  };
}

function lineView(line: ProfitLine) {
  return {
    units: count(line.units),
    revenue: money(line.revenue),
    shopeeFee: money(line.fee),
    productionCost: money(line.productionCost),
    ads: money(line.ads),
    profit: money(line.profit),
    margin: percentage(line.marginPct),
  };
}

function status({ complete, reasons }: Completeness) {
  return { complete, missing: reasons.map((reason) => REASONS[reason]) };
}
