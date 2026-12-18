# Contrato da API para o front

Todas as rotas, com requisição, resposta e erros. Login e conexão com a loja, passo a passo, em
[auth-fluxo.md](auth-fluxo.md). O significado das contas está em
[orders-fluxo.md](orders-fluxo.md), [ads-fluxo.md](ads-fluxo.md) e
[profitability-fluxo.md](profitability-fluxo.md). Perguntas e diagnóstico em
[insights-fluxo.md](../insights-fluxo.md) e [diagnostico-do-anuncio.md](../diagnostico-do-anuncio.md).

## Índice

1. [Convenções](#convenções)
2. [Erros](#erros)
3. [Ordem de uso](#ordem-de-uso)
4. [Todas as rotas](#todas-as-rotas)
5. [Auth](#auth)
6. [Conexão com a loja](#conexão-com-a-loja)
7. [Catalog](#catalog)
8. [Orders](#orders)
9. [Ads](#ads)
10. [Profitability](#profitability)
11. [Flash sales](#flash-sales)
12. [Insights](#insights)

## Convenções

| Tema | Regra |
| --- | --- |
| Base local | `http://localhost:3000` (muda com `PORT`) |
| Autenticação | `Authorization: Bearer <accessToken>` em tudo, menos cadastro e login |
| Corpo | JSON, com `Content-Type: application/json` |
| IDs da Shopee | **string** (podem passar de 2^53): nunca converta para número |
| Dinheiro | número em reais (`10.5` = R$ 10,50) |
| Percentual e razão | fração: `0.14` = 14%. ROAS é um multiplicador: `2` = vendeu o dobro do gasto |
| `null` | não pôde ser calculado ou não é conhecido; **não** é zero |
| Data e hora | ISO 8601 em UTC (`2026-12-05T17:02:58.580Z`) |
| Dia | `AAAA-MM-DD`, no calendário de São Paulo |
| Parâmetro de query desconhecido | ignorado |

Listas paginadas:

```ts
interface Page<T> { items: T[]; page: number; pageSize: number; total: number }
```

`page` começa em 1 (padrão 1, máximo 100000). `pageSize` tem padrão 20 e máximo 100.

## Erros

Há três formatos. Decida pelo `statusCode` e, quando houver, pelo `code`; `message` é texto em inglês
para depuração.

```ts
// 1. regra de negócio
{ statusCode: 409, code: "email_already_registered", message: "Email already registered" }

// 2. validação: sem code; message é lista (corpo e query) ou texto (id no caminho)
{ statusCode: 400, error: "Bad Request", message: ["pageSize must not be greater than 100"] }
{ statusCode: 400, error: "Bad Request", message: "itemId is not a valid Shopee id" }

// 3. sessão e limite: sem code
{ statusCode: 401, message: "Unauthorized" }
{ statusCode: 429, message: "ThrottlerException: Too Many Requests" }
```

```mermaid
flowchart TD
    E["resposta de erro"] --> S{"status"}
    S -- "401 sem code" --> L["apagar o token e ir para o login"]
    S -- "403" --> C["conectar ou reconectar a loja"]
    S -- "409 sync_already_running" --> W["avisar que já há um sync rodando"]
    S -- "429" --> R["esperar os segundos de Retry-After"]
    S -- "502" --> T["Shopee falhou: oferecer tentar de novo"]
    S -- "400, 404, 409" --> M["tratar pelo code ou mostrar a validação"]
    S -- "500" --> G["erro genérico"]
```

| `code` | Status | Significado |
| --- | --- | --- |
| `invalid_password` | 400 | senha fora do tamanho |
| `invalid_credentials` | 401 | email ou senha errados |
| `email_already_registered` | 409 | email em uso |
| `invalid_callback`, `invalid_state`, `shop_id_mismatch`, `main_account_not_supported` | 400 | retorno da Shopee inválido |
| `different_shop_not_supported` | 409 | a conta já tem outra loja |
| `shop_already_connected` | 409 | outra conta ligou a loja no mesmo instante |
| `shopee_not_connected` | 403 (404 em `/auth/shopee/refresh`) | não há loja |
| `shopee_reconnect_required` | 403 | a autorização venceu |
| `shopee_shop_changed` | 409 | a loja da conta mudou durante a operação |
| `shopee_request_failed` | 502 | a Shopee não atendeu |
| `shopee_refresh_failed` | 502 | a renovação do token falhou |
| `sync_already_running` | 409 | já há um sync deste tipo para a conta |
| `product_not_found`, `variant_not_found` | 404 | não existe na loja da conta |
| `product_cost_not_found` | 404 | variação sem custo cadastrado |
| `empty_cost` | 400 | nenhum campo numérico de custo enviado |
| `order_not_found` | 404 | pedido inexistente |
| `invalid_date_range` | 400 | `from` depois de `to` |
| `campaign_not_found` | 404 | campanha inexistente |
| `invalid_period` | 400 | datas da pergunta inválidas |
| `unverified_answer` | 502 | os números da resposta não conferiram |
| `model_unavailable` | 502 | o modelo de IA não respondeu |
| `model_not_configured` | 503 | a IA não está configurada na API |

## Ordem de uso

```mermaid
flowchart TD
    A["login"] --> B["conectar a loja"]
    B --> C["POST /catalog/sync"]
    C --> D["cadastrar o custo de cada variação"]
    D --> E["POST /orders/sync {days: 90}"]
    E --> F["POST /marketing/sync {days: 91}"]
    F --> G["telas: profitability, pedidos, ads, catálogo"]
```

- O catálogo só atualiza por `POST /catalog/sync`. Pedidos e ads também têm job diário às 02:00 de
  São Paulo.
- Para o profitability de 30 dias bastam `days: 31` em ads; para 90 dias, `days: 91`.

### Como chamar um sync

Os três syncs respondem **só quando terminam** e podem levar minutos.

```mermaid
flowchart TD
    A["POST .../sync"] --> B["mostrar carregando e travar o botão;<br/>sem timeout curto no front"]
    B --> C{"HTTP"}
    C -- "200" --> D{"status no corpo"}
    D -- "success" --> OK["recarregar os dados"]
    D -- "partial" --> P["recarregar e avisar, listando errors"]
    D -- "failed" --> F["avisar a falha, listando errors"]
    C -- "409" --> W["já há um sync rodando"]
    C -- "403 ou 502" --> X["tratar pelo code"]
```

**HTTP 200 não garante sucesso: leia `status`.** Se a conexão cair durante a espera, consulte
`GET /catalog/sync/status`, `GET /orders/sync/logs` ou `GET /marketing/sync/logs`.

## Todas as rotas

As rotas de anúncios usam `/marketing`: bloqueadores de anúncios barram URLs com `/ads/`. O prefixo antigo `/ads` ainda responde, só até o front migrar.

| Rota | Login | Loja | Limite |
| --- | --- | --- | --- |
| `POST /auth/register` | não | não | 10/min por IP |
| `POST /auth/login` | não | não | 10/min por IP |
| `POST /auth/logout` | sim | não | |
| `GET /auth/shopee` | sim | não | |
| `GET /auth/shopee/callback` | sim | não | |
| `GET /auth/shopee/status` | sim | não | |
| `POST /auth/shopee/refresh` | sim | sim | 5/min por conta |
| `POST /catalog/sync` | sim | sim | |
| `GET /catalog/sync/status` | sim | não | |
| `GET /catalog/products` | sim | não | |
| `GET /catalog/products/missing-costs` | sim | não | |
| `GET /catalog/products/:itemId` | sim | não | |
| `GET /catalog/products/:itemId/costs` | sim | não | |
| `GET /catalog/products/:itemId/variants/:modelId/cost` | sim | não | |
| `PUT /catalog/products/:itemId/variants/:modelId/cost` | sim | não | |
| `POST /orders/sync` | sim | sim | |
| `GET /orders/sync/logs` | sim | não | |
| `GET /orders` | sim | não | |
| `GET /orders/summary` | sim | não | |
| `GET /orders/:orderSn` | sim | não | |
| `POST /marketing/sync` | sim | sim | |
| `GET /marketing/sync/logs` | sim | não | |
| `GET /marketing/summary` | sim | não | |
| `GET /marketing/campaigns` | sim | não | |
| `GET /marketing/campaigns/:campaignId/performance` | sim | não | |
| `GET /marketing/balance` | sim | sim | 10/min por conta |
| `GET /marketing/alerts` | sim | não | 10/min por conta |
| `GET /profitability/summary` | sim | não | |
| `GET /profitability/products` | sim | não | |
| `GET /profitability/products/:itemId` | sim | não | |
| `GET /profitability/alerts` | sim | não | |
| `GET /profitability/report` | sim | não | |
| `GET /profitability/simulation` | sim | não | |
| `GET /flash-sales/current` | sim | sim | |
| `PUT /flash-sales/automation` | sim | sim | |
| `POST /flash-sales/repeat` | sim | sim | |
| `POST /insights/questions` | sim | não | 10/min por conta, somando as quatro de insights |
| `POST /insights/products/:itemId/questions` | sim | não | idem |
| `GET /insights/products/:itemId/diagnosis` | sim | sim | idem |
| `POST /insights/products/:itemId/diagnosis/suggestions` | sim | sim | idem |
| `POST /insights/new-listing-draft` | sim | não | 5/min por conta, só desta rota |

"Loja: não" quer dizer que a rota responde sem loja: listas vêm vazias e um item específico responde
404.

## Auth

### `POST /auth/register`

```ts
// corpo
{ email: string; password: string }
// 201
{ id: string; email: string; createdAt: string }
```

Erros: `400` validação ou `invalid_password`, `409 email_already_registered`, `429`.

### `POST /auth/login`

```ts
// corpo
{ email: string; password: string }
// 200
{ accessToken: string; expiresIn: number } // segundos: 86400
```

Erros: `400` validação, `401 invalid_credentials`, `429`.

### `POST /auth/logout`

Sem corpo. `204` sem conteúdo. Não invalida o token.

## Conexão com a loja

```ts
interface ConnectionStatus {
  connected: boolean;
  needsReconnect: boolean;
  shopId: string | null;
  expiresAt: string | null;
}
```

| Rota | Entrada | `200` | Erros |
| --- | --- | --- | --- |
| `GET /auth/shopee` | | `{ url: string }` | |
| `GET /auth/shopee/callback` | query `code`, `shop_id`, `state`, `main_account_id?` | `ConnectionStatus` | `400`, `409`, `502` |
| `GET /auth/shopee/status` | | `ConnectionStatus` | |
| `POST /auth/shopee/refresh` | | `ConnectionStatus` | `404`, `429`, `502` |

## Catalog

### `POST /catalog/sync`

Sem corpo.

```ts
interface CatalogSyncSummary {
  status: "success" | "partial" | "failed";
  productsFound: number;
  productsSaved: number;
  variantsSaved: number;
  productsFailed: number;
  productsDeactivated: number;
  errors: { itemId: string | null; code: string }[];
}
```

Erros: `403`, `409 sync_already_running` ou `shopee_shop_changed`, `502`.

### `GET /catalog/sync/status`

```ts
{
  lastSyncedAt: string | null; // último sync que percorreu o catálogo inteiro
  lastRun: (Omit<CatalogSyncSummary, "status"> & {
    startedAt: string;
    finishedAt: string | null;
    status: "success" | "partial" | "failed" | null; // null: não terminou
  }) | null;
  totalProducts: number;
  totalVariants: number;
}
```

### `GET /catalog/products`

Query: `status?` = `active` ou `inactive`, `search?` (até 100 caracteres), `page?`, `pageSize?`. Ordem: nome.

`search` procura no nome do produto, sem diferenciar acento nem maiúscula. Aceita pedaço de palavra
e qualquer ordem, e todas as palavras precisam aparecer. Combina com `status`; `total` conta só o
que casou. No front, mandar com debounce e voltar para `page=1` quando o termo mudar.

```ts
Page<{
  itemId: string;
  name: string;
  status: string;          // "NORMAL" é ativo; qualquer outro valor é inativo
  coverUrl: string | null; // capa; null se o produto não tem foto ou ainda não foi sincronizado de novo
  minPrice: number | null; // menor preço entre as variações ativas
  totalStock: number;
}>
```

### `GET /catalog/products/:itemId`

```ts
{
  itemId: string;
  name: string;
  status: string;
  hasModel: boolean;       // false: produto sem variações, com uma só de modelId "0"
  syncedAt: string | null;
  images: string[];        // galeria em ordem; a primeira é a capa
  variants: {              // só as ativas
    modelId: string;
    name: string | null;
    imageUrl: string | null; // foto da opção da variação (ex.: a cor); null se não tem
    price: number | null;
    originalPrice: number | null;
    stockAvailable: number;
    stockReserved: number;
  }[];
}
```

Erros: `400` id inválido, `404 product_not_found`.

### `GET /catalog/products/missing-costs`

Query: `page?`, `pageSize?`. Só produtos ativos com alguma variação ativa sem custo completo.

```ts
Page<{
  itemId: string;
  name: string;
  status: string;
  variants: { modelId: string; name: string | null; hasCost: boolean }[]; // só as pendentes
}>
```

`hasCost: true` aqui quer dizer custo cadastrado, mas incompleto.

### Custos

```ts
interface Cost {
  unitCost: number | null;      // reais por unidade: produzir ou comprar
  packagingCost: number | null; // reais por unidade
  notes: string | null;
}
type CostView = Cost & { modelId: string; isComplete: boolean };
```

`isComplete` exige `unitCost` e `packagingCost`; `0` conta como preenchido.

| Rota | `200` | Erros |
| --- | --- | --- |
| `GET /catalog/products/:itemId/costs` | `{ itemId, variants: { modelId, name, cost: Cost \| null, isComplete }[] }` | `404 product_not_found` |
| `GET /catalog/products/:itemId/variants/:modelId/cost` | `CostView` | `404 product_not_found`, `variant_not_found`, `product_cost_not_found` |
| `PUT /catalog/products/:itemId/variants/:modelId/cost` | `CostView` | `400`, `404 product_not_found`, `variant_not_found` |

#### Gravar custo

```json
{ "unitCost": 89.9, "packagingCost": 2, "notes": null }
```

| Regra | Valor |
| --- | --- |
| Substitui o custo inteiro | campo omitido vira `null` |
| Ao menos um campo numérico | senão `400 empty_cost` (`notes` sozinho não conta) |
| Valores em reais | de 0 a 99999999.99, até 2 casas |
| Campos do custo 3D | `filamentGrams`, `filamentPricePerKg`, `energyCost`, `failureReserve`, `filamentCost`, `shopeeFeePct`: `400`, mesmo como `null` |
| `notes` | até 2000 caracteres |
| Campo desconhecido | `400`: **não** devolva `modelId` ou `isComplete` no corpo |

```mermaid
flowchart LR
    G["GET .../cost<br/>404 product_cost_not_found = formulário vazio"] --> F["formulário com todos os campos"]
    F --> P["PUT com os 6 campos, sem modelId e isComplete"]
```

## Orders

### `POST /orders/sync`

```ts
// corpo opcional
{ days?: number } // inteiro de 1 a 90; padrão 30
```

```ts
interface OrderSyncLog {
  id: string;
  trigger: "manual" | "scheduled";
  status: "success" | "partial" | "failed" | null; // null: não terminou
  syncedFrom: string;      // data e hora
  syncedTo: string;
  listingComplete: boolean;
  ordersFound: number;
  ordersSaved: number;
  errors: { orderSn: string | null; from: string | null; to: string | null; code: string }[];
  startedAt: string;
  finishedAt: string | null;
}
```

Erros: `400`, `403`, `409`, `502`.

`GET /orders/sync/logs?page&pageSize` devolve `Page<OrderSyncLog>`, do mais novo ao mais antigo.

### `GET /orders`

Query: `status?` (maiúsculas e `_`, como `COMPLETED`), `from?` e `to?` (dias, inclusivos),
`page?`, `pageSize?`. Ordem: criação, do mais novo ao mais antigo.

```ts
Page<{
  orderSn: string;
  status: string;
  totalAmount: number | null;
  buyerPaidAmount: number | null;
  createTime: string;
  payTime: string | null;
  updateTime: string;
  units: number;
}>
```

Erros: `400` validação ou `invalid_date_range`.

### `GET /orders/:orderSn`

Os mesmos campos, sem `units`, mais:

```ts
items: {
  itemId: string;
  modelId: string;
  itemName: string | null;
  modelName: string | null;
  quantity: number;
  discountedPrice: number;      // preço unitário com desconto
  originalPrice: number | null;
  promotionType: string | null;
  promotionGroupId: string | null;
}[]
```

Erros: `400`, `404 order_not_found`.

### `GET /orders/summary`

Query: `period?` = `7d`, `30d` (padrão) ou `90d`. Inclui hoje.

```ts
{
  period: "7d" | "30d" | "90d";
  from: string;                 // data e hora
  to: string;
  coveredFrom: string | null;
  lastSyncedAt: string | null;
  complete: boolean;            // false: faltam dados no período
  failedOrders: number;
  totalOrders: number;
  unitsSold: number;
  unpricedUnits: number;
  grossRevenue: number;
  items: {                      // da maior receita à menor
    itemId: string;
    modelId: string;
    itemName: string | null;
    modelName: string | null;
    units: number;
    orders: number;
    unpricedUnits: number;
    revenue: number;
  }[];
}
```

## Ads

Períodos: `today`, `7d`, `30d` (padrão), `90d`. Incluem hoje.

Campos comuns:

```ts
interface Freshness {
  complete: boolean;
  lastSyncedAt: string | null;
  failedCampaigns: number;
}
interface Health {
  expense: number;
  impressions: number;
  clicks: number;
  ctr: number | null;
  costPerClick: number | null;
  directOrders: number;
  directGmv: number;
  directRoas: number | null;
  directAcos: number | null;
  directConversionRate: number | null;
  directCostPerOrder: number | null;
}
interface Campaign {
  campaignId: string;
  name: string | null;
  adType: string | null;
  placement: string | null;
  status: string | null;   // como a Shopee manda: ongoing, paused, ended, closed...
  itemIds: string[];
  isListed: boolean;       // false: sumiu da listagem da Shopee
  budget: number | null;
  startsAt: string | null;
  endsAt: string | null;
}
```

### `POST /marketing/sync`

```ts
// corpo opcional
{ days?: number } // inteiro de 1 a 180; padrão 30; conta hoje
```

```ts
interface AdSyncLog {
  id: string;
  trigger: "manual" | "scheduled";
  status: "success" | "partial" | "failed" | null;
  syncedFrom: string;      // dia
  syncedTo: string;        // dia
  listingComplete: boolean;
  campaignsFound: number;
  campaignsSynced: number;
  campaignsFailed: number;
  errors: { campaignId: string | null; from: string | null; to: string | null; code: string }[];
  startedAt: string;
  finishedAt: string | null;
}
```

Erros: `400`, `403`, `409`, `502`. `GET /marketing/sync/logs?page&pageSize` devolve `Page<AdSyncLog>`.

### Leituras

| Rota | Query | `200` |
| --- | --- | --- |
| `GET /marketing/summary` | `period?` | `{ period, from, to } & Freshness & Health` |
| `GET /marketing/campaigns` | `period?`, `status?` (minúsculas e `_`), `page?`, `pageSize?` | `{ period, from, to } & Freshness & Page<Campaign & Health>`, do maior gasto ao menor |
| `GET /marketing/campaigns/:campaignId/performance` | `period?` | `{ period, from, to, campaign: Campaign, days: Day[] } & Freshness` |

`from` e `to` são dias.

```ts
interface Day {
  date: string;
  impressions: number;
  clicks: number;
  ctr: number | null;
  expense: number;
  costPerClick: number | null;
  directOrders: number;   directItems: number;   directGmv: number;
  directRoas: number | null;   directAcos: number | null;
  directConversionRate: number | null;   directCostPerOrder: number | null;
  broadOrders: number;    broadItems: number;    broadGmv: number;
  broadRoas: number | null;    broadAcos: number | null;
  broadConversionRate: number | null;    broadCostPerOrder: number | null;
}
```

Erros do desempenho: `400`, `404 campaign_not_found`.

### `GET /marketing/balance`

Consulta a Shopee na hora.

```ts
{ balance: number; measuredAt: string }
```

Erros: `403`, `429`, `502`.

### `GET /marketing/alerts`

```ts
Freshness & {
  balanceChecked: boolean;
  items: (
    | {
        type: "no_conversion" | "low_roas";
        reason: string;            // texto em português, pronto para exibir
        campaignId: string;
        name: string | null;
        from: string; to: string;
        expense: number; clicks: number;
        directOrders: number; directGmv: number;
        directRoas: number | null;
      }
    | {
        type: "low_balance";
        reason: string;
        balance: number;
        averageDailyExpense: number;
        daysLeft: number;
      }
  )[];
}
```

Lista vazia só significa "tudo bem" com `complete` e `balanceChecked` verdadeiros.

## Profitability

`period?` = `7d`, `30d` (padrão) ou `90d`, em dias fechados terminando **ontem**. Por isso os números
podem diferir de orders e ads, que incluem hoje.

Cabeçalho presente em todas as respostas:

```ts
interface Header {
  period: "7d" | "30d" | "90d";
  from: string; to: string;          // dias
  periodEnd: "yesterday";
  note: "shopee_summary_includes_today";
  complete: boolean;                 // false: os números podem mudar
  ordersSyncedAt: string | null;
  adsSyncedAt: string | null;
  catalogSyncedAt: string | null;
}
type State = "healthy" | "warning" | "loss" | "no_data" | "no_sales";
interface Diagnosis {
  code: "ads_not_converting" | "selling_at_loss" | "ads_over_margin"
      | "roas_below_break_even" | "stale_stock" | "missing_cost" | "positive_trend";
  diagnosis: string;                 // texto em português
  recommendation: string;
  severity: "critical" | "warning" | "info";
}
interface MissingCost { modelId: string; name: string | null; inCatalog: boolean }
interface Product {
  itemId: string;
  name: string | null;
  status: State;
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
  comboItems: { modelId: string; name: string | null; units: number }[];
  complete: boolean;
  diagnoses: Diagnosis[];
}
interface Variant {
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
interface Summary {
  products: { total: number } & Record<State, number>;
  totals: { revenue: number; adsExpense: number };
  known: { revenue: number; productionCost: number; shopeeFee: number; adsExpense: number };
  profitKnown: number | null;
  marginPct: number | null;
  unattributedAdsExpense: number;
  productsWithoutCost: {
    itemId: string; name: string | null;
    revenue: number; adsExpense: number;
    missingCosts: MissingCost[];
  }[];
}
```

| Rota | Query | `200` |
| --- | --- | --- |
| `GET /profitability/summary` | `period?` | `Header & Summary` |
| `GET /profitability/products` | `period?`, `status?` (um `State`), `page?`, `pageSize?` | `Header & Page<Product>`, do menor lucro ao maior; sem custo por último |
| `GET /profitability/products/:itemId` | `period?` | `Header & { product: Product; variants: Variant[] }` |
| `GET /profitability/alerts` | `period?`, `page?`, `pageSize?` | `Header & Page<Product>`: só quem tem diagnóstico `critical` ou `warning`, por impacto |
| `GET /profitability/report` | `period?`, `format?` (só `json`) | `Header & { generatedAt: string; legend: Record<string, string>; limitations: string[]; summary: Summary; products: (Product & { variants: Variant[] })[] }` |

Erros: `400` validação; no produto, `404 product_not_found`.

No detalhe, `complete` aparece no cabeçalho e fala daquele produto.

```mermaid
flowchart TD
    A["mostrar os números"] --> C{"complete?"}
    C -- "false" --> W["avisar que os dados estão incompletos"]
    C -- "true" --> N{"valor null?"}
    W --> N
    N -- "sim" --> T["mostrar traço, nunca R$ 0,00"]
    N -- "não" --> V["mostrar o valor"]
```

### `GET /profitability/simulation`

Conta de uma venda de um produto que ainda não existe na loja. Não lê o catálogo nem as vendas.
Query: `price` e `unitCost` obrigatórios; `packagingCost` (padrão 0) e `targetMarginPct` (padrão 20, de
0 a 90) opcionais. Valores em reais, até 2 casas e no máximo 100000. Fora disso, `400 validation`.

```ts
interface Simulation {
  price: number; fee: number; unitCost: number; packagingCost: number;
  profitPerSale: number;
  marginPct: number | null;
  sellsAtLoss: boolean;            // lucro por venda <= 0
  breakEvenRoas: number | null;    // null se sellsAtLoss
  minPrice: number | null;         // menor preço com lucro > 0 e margem >= targetMarginPct, em qualquer faixa de taxa
  targetMarginPct: number;
  targetRoas: number | null;       // null se a margem antes do Ads <= a margem alvo
}
```

Resposta `200`.

## Flash sales

Regras em [flash-sale-fluxo.md](flash-sale-fluxo.md). As três rotas pedem loja conectada: sem ela,
`403`.

```ts
interface FlashSale { id: string; status: number; startsAt: string; endsAt: string } // status 1 = ativa, 2 = desativada

interface Offer {
  itemId: string;
  modelId: string | null; // null: produto sem variação
  itemName: string | null;
  itemImage: string | null; // miniatura do produto, link público da Shopee
  name: string | null;    // nome da variação
  price: number;
  stock: number;          // estoque reservado para a oferta
  purchaseLimit: number;  // 0 = sem limite
  enabled: boolean;
}

interface FlashSaleRun {
  targetDay: string;
  trigger: "manual" | "scheduled";
  status: "running" | "created" | "already_exists" | "no_source" | "failed";
  flashSaleId: string | null;
  sentCount: number;      // variações enviadas
  rejected: { itemId: string; modelId: string | null; itemName: string | null; name: string | null; reason: string }[];
  errorCode: string | null; // "no_slot", "no_item_accepted" ou o código da Shopee
  createdAt: string;
}
```

### `GET /flash-sales/current`

```ts
{
  current: (FlashSale & { offers: Offer[] }) | null; // oferta no ar
  next: FlashSale | null;                            // próxima agendada
  automation: { enabled: boolean };
  lastRun: FlashSaleRun | null;
}
```

Erros: `403`, `502`.

### `PUT /flash-sales/automation`

Corpo e resposta: `{ "enabled": boolean }`. Erros: `400`, `403`.

### `POST /flash-sales/repeat`

Sem corpo. Cria a oferta de amanhã e responde `200` com `FlashSaleRun`; decida pelo `status`, não
pelo `200`. **Escreve na loja real.** Erros: `403`, `409` `sync_already_running` ou
`shopee_shop_changed`, `502`.

## Insights

Perguntas sobre um produto e diagnóstico do anúncio. As quatro rotas somam **10 chamadas por minuto**
por conta, juntas, e nenhuma grava nada. Os corpos, os exemplos e os textos de tela estão em
[front-chat-contrato.md](../front-chat-contrato.md) (perguntas) e
[diagnostico-do-anuncio.md](../diagnostico-do-anuncio.md) (diagnóstico e sugestões).

### Perguntas

| Rota | Corpo |
| --- | --- |
| `POST /insights/products/:itemId/questions` | `Question` |
| `POST /insights/questions` | `Question & { itemId?: string }`; sem `itemId`, a API acha o produto pelo nome escrito na pergunta |

```ts
interface Question {
  question: string;                                  // até 500
  history?: { question: string; answer: string }[];  // até 10; question até 500, answer até 4000
  from?: string;                                     // AAAA-MM-DD; vão os dois ou nenhum
  to?: string;                                       // até ontem, no máximo 90 dias
}

type Reply =
  | {
      type: "answer";
      answer: string;
      product: { itemId: string; name: string };
      periods: { from: string; to: string }[];
      complete: boolean;
      catalogSyncedAt: string | null;
      figures: {
        tool: "sales_and_profit" | "unit_margin" | "ads_performance" | "selling_prices";
        product: { itemId: string; name: string };
        from: string | null;
        to: string | null;
        data: object; // números já formatados como texto; formato por tool no front-chat-contrato
      }[];
    }
  | {
      type: "choose_product"; // só em POST /insights/questions
      reason: "ambiguous" | "not_found" | "unspecified";
      answer: string;
      candidates: { itemId: string; name: string }[];
      total: number;
    };
```

Resposta `200`. Erros: `400` validação ou `invalid_period`, `404 product_not_found`, `429`,
`502 unverified_answer` ou `model_unavailable`, `503 model_not_configured`.

### `GET /insights/products/:itemId/diagnosis`

```ts
{
  itemId: string;
  name: string;
  checkedAt: string;
  signals: {
    pillar: "block" | "listing" | "market" | "shop";
    code: string;
    status: "problem" | "attention" | "not_enough_data" | "ok"; // a lista vem nesta ordem
    source: "shopee" | "reference";
    value: unknown;     // depende do code
    reference: unknown; // depende do code
  }[];
  keywords: { keyword: string; searchVolume: number; inTitle: boolean; inFirst45: boolean }[];
  reviews: { rating: number; text: string; date: string }[];
}
```

Lê a Shopee a cada chamada. Os `code` e o `value` de cada um estão na tabela de sinais do
[diagnostico-do-anuncio.md](../diagnostico-do-anuncio.md#sinais). Erros: `400`, `403`, `404 product_not_found`,
`409`, `429`, `502 shopee_request_failed`.

### `POST /insights/products/:itemId/diagnosis/suggestions`

Sem corpo. Sugestões de IA, só quando o lojista pedir; a chamada ao modelo leva cerca de 15 s.

```ts
{
  titles: string[];       // podem vir menos de 3
  description: string;
  photoCritique: string;
  imagePrompts: { photo: "cover" | "existing" | "new"; imageUrl: string | null; prompt: string }[];
  unverified: string[];   // números do texto que não estão nos dados do anúncio
}
```

Resposta `200`. Erros: os do diagnóstico, mais `502 model_unavailable` e `503 model_not_configured`.

### `POST /insights/new-listing-draft`

Rascunho de um produto novo. Corpo `{ description: string }`, de 10 a 1000 caracteres (espaços nas
pontas são cortados). Só a descrição vai ao modelo. A chamada leva cerca de 15 s. Limite próprio de
5 por minuto por conta.

```ts
{
  titles: string[];       // de 1 a 3; título com número ou medida (500 ml, 8 kg) que a descrição não tem é descartado
  description: string;
  keywordSource: "model"; // as palavras-chave são estimadas, não vêm da Shopee
  imagePrompts: { slot: "cover" | "second" | "third" | "fourth" | "fifth"; prompt: string }[];
  checklist: { id: "photos" | "video" | "title" | "attributes" | "description"; text: string; source: "reference" }[];
  unverified: string[];   // números e medidas da descrição gerada que não estão na descrição enviada
}
```

Resposta `200`. Erros: `400 validation`, `429`, `502 model_unavailable` (inclui menos de 5 prompts e
nenhum título aproveitável) e `503 model_not_configured`.
