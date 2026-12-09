import type { ToolDeclaration } from './chat-model';
import { count, decimal, fullDay, money, percentage, shortDay } from './format';
import { lengthOf, MAX_DAYS, type Period } from './period';
import type {
  AdNumbers,
  AdsPerformance,
  Completeness,
  MissingReason,
  ProfitLine,
  SalesAndProfit,
  SellingPrices,
  UnitMargin,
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

const VARIANT = {
  variant: {
    type: 'string',
    description:
      'Nome da variação, só se o lojista citou uma. Sem ela, vêm todas.',
  },
};

export const FIND_PRODUCT: ToolDeclaration = {
  name: 'find_product',
  description:
    'Acha o produto do lojista pelo nome. Chame antes das outras ferramentas, com só o nome do produto, usando palavras que o lojista escreveu.',
  parameters: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        description: 'Nome do produto, ou parte dele, como o lojista escreveu.',
      },
    },
    required: ['name'],
  },
};

export const TOOLS: ToolDeclaration[] = [
  {
    name: 'sales_and_profit',
    description:
      'Vendas, receita, taxa da Shopee, custo de produção, ads, lucro e margem do produto, por variação e no total, e o ads da loja inteira.',
    parameters: withVariant(DATES),
  },
  {
    name: 'unit_margin',
    description:
      'Quanto sobra por venda de cada variação no preço atual, antes do ads, com preço, preço cheio, taxa, custo e estoque.',
    parameters: withVariant({ type: 'object', properties: {} }),
  },
  {
    name: 'ads_performance',
    description:
      'Desempenho do ads do produto: gasto, pedidos e vendas diretas, ROAS, ROAS de equilíbrio, custo por pedido direto, vendas necessárias sem ads para o mesmo lucro, números por dia e estoque.',
    parameters: DATES,
  },
  {
    name: 'selling_prices',
    description:
      'Preços praticados no período por variação, com a promoção, o preço cheio e as unidades.',
    parameters: withVariant(DATES),
  },
];

function withVariant(parameters: { type: string; properties: object }) {
  return {
    ...parameters,
    properties: { ...parameters.properties, ...VARIANT },
  };
}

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

export function marginView({ variants, ...figures }: UnitMargin) {
  return {
    ...status(figures),
    variants: variants.map((variant) => ({
      name: variant.name,
      currentPrice: money(variant.price),
      fullPrice: money(variant.originalPrice),
      shopeeFee: money(variant.fee),
      unitCost: money(variant.unitCost),
      leftPerSaleBeforeAds: money(variant.margin),
      stock: count(variant.stock),
    })),
  };
}

export function adsView(figures: AdsPerformance) {
  return {
    ...status(figures),
    ...adNumbers(figures),
    roas: ratioView(figures.roas),
    breakEvenRoas: ratioView(figures.breakEvenRoas),
    costPerDirectOrder: money(figures.costPerDirectOrder),
    salesNeededWithoutAds: count(figures.salesNeededWithoutAds),
    days: figures.days.map((day) => ({
      date: shortDay(day.date),
      ...adNumbers(day),
    })),
    stock: figures.stock.map(({ name, stock }) => ({
      name,
      stock: count(stock),
    })),
  };
}

export function pricesView({ variants, ...figures }: SellingPrices) {
  return {
    ...status(figures),
    variants: variants.map(({ name, prices }) => ({
      name,
      prices: prices.map((sold) => ({
        price: money(sold.price),
        fullPrice: money(sold.originalPrice),
        promotion: sold.promotion ?? 'sem promoção',
        units: count(sold.units),
      })),
    })),
  };
}

function adNumbers({ expense, directOrders, directSales }: AdNumbers) {
  return {
    expense: money(expense),
    directOrders: count(directOrders),
    directSales: money(directSales),
  };
}

function ratioView(value: number | null) {
  return value === null ? null : decimal(value, 2);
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
