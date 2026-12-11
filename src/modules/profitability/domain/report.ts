export const LEGEND = {
  legend: 'Explicação de cada campo deste relatório',
  limitations: 'O que a conta não sabe ou estima',
  summary: 'Resumo da loja inteira no período',
  products:
    'No topo do relatório, a lista de produtos; dentro de summary, a quantidade de produtos por estado',
  total: 'Quantidade total de produtos',
  healthy: 'Quantidade de produtos com margem de 20% ou mais',
  warning: 'Quantidade de produtos com margem de 0% a menos de 20%',
  loss: 'Quantidade de produtos com prejuízo',
  no_data: 'Quantidade de produtos sem custo para calcular',
  no_sales: 'Quantidade de produtos sem venda e sem gasto em ads',
  itemId: 'Identificador do produto na Shopee',
  name: 'Nome do produto ou da variação; null quando desconhecido',
  variants: 'Variações do produto, cada uma com as próprias contas, sem ads',
  modelId:
    'Identificador da variação na Shopee; 0 é a variação única de produto sem variações',
  code: 'Identificador fixo do diagnóstico',
  diagnosis: 'O problema ou a oportunidade, em texto',
  recommendation: 'O que fazer a respeito',
  severity: 'critical (agir agora), warning (atenção) ou info (oportunidade)',
  period:
    'Período analisado: 7d, 30d ou 90d, em dias fechados de São Paulo terminando ontem',
  from: 'Primeiro dia analisado (AAAA-MM-DD)',
  to: 'Último dia analisado (AAAA-MM-DD)',
  periodEnd: 'O período termina ontem',
  note: 'Os resumos de pedidos e de ads incluem hoje, por isso podem diferir',
  complete:
    'false quando faltam dias sincronizados, há falha pendente ou item vendido a preço 0: os números podem mudar',
  generatedAt: 'Momento em que o relatório foi gerado (ISO 8601)',
  ordersSyncedAt: 'Até quando os pedidos foram sincronizados (ISO 8601)',
  adsSyncedAt: 'Fim do último sync de ads (ISO 8601)',
  catalogSyncedAt: 'Fim do último sync completo do catálogo (ISO 8601)',
  status:
    'Estado do produto: healthy (margem de 20% ou mais), warning (de 0% a menos de 20%), loss (prejuízo), no_data (falta custo), no_sales (sem venda e sem gasto em ads)',
  units: 'Unidades vendidas com preço maior que 0',
  revenue: 'Receita bruta em reais: preço com desconto vezes quantidade',
  productionCost:
    'Custo de produção em reais: custo da unidade informado pelo lojista mais a embalagem, vezes unidades',
  shopeeFee:
    'Taxa Shopee em reais, estimada pela tabela de faixas: a taxa de cada unidade pelo preço pago por ela',
  adsExpense: 'Gasto em ads em reais',
  netProfit: 'Lucro em reais: receita menos produção, taxa e ads',
  marginPct: 'Lucro dividido pela receita, como fração (0.2 é 20%)',
  contributionProfit: 'Receita menos produção e taxa da variação, em reais',
  contributionMarginPct:
    'contributionProfit dividido pela receita, como fração',
  roas: 'Vendas diretas dos anúncios divididas pelo gasto deles',
  breakEvenRoas:
    'ROAS mínimo para não perder dinheiro: receita dividida por receita menos produção e taxa',
  missingCosts:
    'Variações sem custo completo; inCatalog false quer dizer que a variação não está no catálogo',
  missingVariantWarning:
    'Há venda de variação ou produto que não está no catálogo',
  comboItems: 'Itens vendidos a preço 0, fora de units, receita e custo',
  inCatalog: 'A variação está no catálogo sincronizado',
  isActive: 'A variação está ativa no catálogo',
  diagnoses:
    'Problemas e oportunidades, cada um com code, diagnosis, recommendation e severity (critical, warning, info)',
  totals: 'Receita e gasto em ads da loja inteira, em reais',
  known: 'Somas em reais só dos produtos com custo completo',
  profitKnown:
    'Soma do lucro dos produtos com custo completo, sem descontar unattributedAdsExpense',
  unattributedAdsExpense:
    'Gasto em reais de campanhas sem produto ou com mais de um produto',
  productsWithoutCost: 'Produtos que ficaram fora de profitKnown',
  null: 'Valor null não pôde ser calculado; não significa zero',
};

export const LIMITATIONS = [
  'A taxa Shopee é estimada pela tabela de faixas, não pelo repasse real',
  'O custo cadastrado hoje vale também para vendas passadas',
  'Vouchers, frete e devoluções posteriores não entram na conta',
  'O gasto em ads é informado por produto e não é dividido por variação',
  'Item vendido a preço 0 fica fora da receita e do custo',
  'profitKnown não desconta o gasto em ads não atribuído',
  'Um anúncio criado há menos de 30 dias pode aparecer como estoque parado',
];
