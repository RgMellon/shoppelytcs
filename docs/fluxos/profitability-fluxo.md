# Fluxo e regras de Profitability

Como o módulo `profitability` calcula o lucro. Ele não tem tabela, não grava nada e não chama a
Shopee: lê o que os syncs de catálogo, pedidos e ads já gravaram e calcula a cada requisição.

## Índice

1. [Visão geral](#visão-geral)
2. [Antes de ler os números](#antes-de-ler-os-números)
3. [Caminho de uma requisição](#caminho-de-uma-requisição)
4. [Dados que ele lê](#dados-que-ele-lê)
5. [Período](#período)
6. [Como o lucro é montado](#como-o-lucro-é-montado)
7. [De quem é cada venda](#de-quem-é-cada-venda)
8. [De quem é cada gasto em ads](#de-quem-é-cada-gasto-em-ads)
9. [Estados](#estados)
10. [Dados completos](#dados-completos)
11. [Diagnósticos](#diagnósticos)
12. [Lista, resumo, alertas e relatório](#lista-resumo-alertas-e-relatório)
13. [Exemplo da loja inteira](#exemplo-da-loja-inteira)
14. [Simulação de um produto novo](#simulação-de-um-produto-novo)
15. [O que a conta não sabe](#o-que-a-conta-não-sabe)
16. [Comportamentos que surpreendem](#comportamentos-que-surpreendem)
17. [Onde está cada regra no código](#onde-está-cada-regra-no-código)

## Visão geral

```mermaid
flowchart LR
    X["API Shopee"]
    U["Lojista"]
    X -->|"sync manual"| K["catalog<br/>produtos, variações, estoque"]
    U -->|"cadastra custos"| K
    X -->|"sync manual e job diário"| O["orders<br/>pedidos e itens"]
    X -->|"sync manual e job diário"| A["ads<br/>campanhas e gasto por dia"]
    K --> P["profitability<br/>calcula na hora, sem gravar"]
    O --> P
    A --> P
    P --> R["produtos, resumo,<br/>alertas e relatório"]
```

| Rota | Para quê |
| --- | --- |
| `GET /profitability/products?period=&status=&page=&pageSize=` | todos os produtos, do menor lucro ao maior |
| `GET /profitability/products/:itemId?period=` | um produto, variação por variação |
| `GET /profitability/summary?period=` | a loja inteira |
| `GET /profitability/alerts?period=&page=&pageSize=` | o que precisa de ação, por impacto |
| `GET /profitability/report?period=&format=json` | tudo junto, com legenda e limitações |

Todas exigem login e mostram só os dados do usuário e da loja conectada.

## Antes de ler os números

```mermaid
flowchart TD
    S1["1. POST /catalog/sync"] --> S2["2. Cadastrar o custo de cada variação"]
    S2 --> S3["3. POST /orders/sync com days até 90"]
    S3 --> S4["4. POST /marketing/sync com days de 31 para 30d, ou 91 para 90d"]
    S4 --> S5["5. GET /profitability/summary"]
    S5 --> D{"complete é true?"}
    D -->|"sim"| OK["o período foi lido inteiro"]
    D -->|"não"| V["ver Dados completos"]
```

- O período termina ontem e o sync de ads conta hoje, por isso `30d` pede `days` de pelo menos 31
  (o padrão do sync de ads é 30) e `90d`, de pelo menos 91.
- Um sync de pedidos de 90 dias começa no meio do dia D-90: o período `90d` só fica completo a
  partir do dia seguinte, com o job diário.
- Pedidos e ads têm job diário. O catálogo **só sincroniza à mão**.

## Caminho de uma requisição

```mermaid
sequenceDiagram
    participant C as Cliente
    participant P as modules/profitability
    participant K as modules/catalog
    participant O as modules/orders
    participant A as modules/ads
    C->>P: 1. GET /profitability/... com o JWT
    par leituras ao mesmo tempo
        P->>K: 2. ReadCatalogUseCase
        K-->>P: produtos, custos e estoque
    and
        P->>O: 3. ReadSalesUseCase
        O-->>P: itens vendidos e cobertura
    and
        P->>A: 4. ReadAdSpendUseCase
        A-->>P: campanhas, gasto por dia, cobertura e falhas
    end
    P->>P: 5. cálculo, estado e diagnóstico
    P-->>C: 6. JSON
```

Cada módulo continua dono das suas tabelas e regras (ADR-023). `profitability` recebe dados simples
e não sabe como foram gravados.

## Dados que ele lê

```mermaid
erDiagram
    products ||--o{ product_variants : "tem"
    product_variants |o--o| product_costs : "custa"
    orders ||--o{ order_items : "contém"
    product_variants |o..o{ order_items : "ligação por item_id e model_id"
    products |o..o{ ad_campaigns : "ligação por item_ids"
    ad_campaigns ||--o{ ad_daily_performance : "tem um registro por dia"
```

As linhas pontilhadas são ligações lógicas, sem chave estrangeira: pode existir venda ou campanha
de um produto que o catálogo não conhece.

| De onde | O que usa |
| --- | --- |
| catálogo | nome, se está ativo, se tem variações, estoque disponível, custos, data do sync de cada produto |
| pedidos | itens dos pedidos que contam como venda, quantidade, preço com desconto, data de criação; logs de sync para a cobertura |
| ads | produtos da campanha, status, se está listada; por dia, gasto, GMV direto e pedidos diretos; logs de sync para cobertura e falhas |

Venda é o mesmo conjunto de status de `GET /orders/summary`: `READY_TO_SHIP`, `PROCESSED`,
`SHIPPED`, `TO_CONFIRM_RECEIVE` e `COMPLETED`.

## Período

`period` é `7d`, `30d` (padrão) ou `90d`, em **dias fechados** de São Paulo terminando ontem.

```mermaid
flowchart LR
    A["D-N<br/>primeiro dia"] --> B["..."] --> C["ontem<br/>último dia"]
    C -.-> H["hoje<br/>fica de fora"]
```

Em 05/12, `7d` vai de 28/11 a 04/12. Os resumos de pedidos e de ads incluem hoje, então os números
diferem; toda resposta traz `periodEnd: "yesterday"` e `note: "shopee_summary_includes_today"`.

Alguns diagnósticos olham sempre os últimos 30 dias (e a tendência, 7 contra 30), qualquer que seja
o `period`.

## Como o lucro é montado

```mermaid
flowchart TD
    V["itens vendidos com preço maior que 0"] --> U["units"]
    V --> R["revenue<br/>preço com desconto x quantidade"]
    U --> PC["productionCost<br/>custo unitário x unidades"]
    V --> F["shopeeFee<br/>faixa do preço de cada unidade, somada"]
    R --> CP["contributionProfit<br/>receita - produção - taxa"]
    PC --> CP
    F --> CP
    CP --> NP["netProfit<br/>contribuição somada - ads do produto"]
    AD["adsExpense<br/>campanhas do produto"] --> NP
    NP --> M["marginPct<br/>netProfit / revenue"]
    AD --> RO["roas<br/>GMV direto / adsExpense"]
    CP --> BE["breakEvenRoas<br/>revenue / contributionProfit"]
```

Exemplo: 10 unidades a R$ 50, custos 3,50 + 1,50 + 2 + 0,50, ads de R$ 80 e GMV direto de R$ 160.

| Campo | Conta | Exemplo | Vem `null` quando |
| --- | --- | --- | --- |
| `units` | unidades vendidas com preço maior que 0 | 10 | nunca |
| `revenue` | preço com desconto × quantidade | 500 | nunca |
| `productionCost` | (`unitCost` + `packagingCost`) × unidades | 75 | falta custo |
| `shopeeFee` | soma da taxa de cada unidade pela [tabela de faixas](#taxa-da-shopee) | 145 | falta custo |
| `contributionProfit` | receita − produção − taxa (só na variação) | 280 | falta custo |
| `contributionMarginPct` | contribuição ÷ receita (só na variação) | 0,56 | falta custo ou sem receita |
| `adsExpense` | gasto das campanhas do produto (só no produto) | 80 | nunca |
| `netProfit` | receita − produção − taxa − ads | 200 | falta custo |
| `marginPct` | lucro ÷ receita, fração | 0,4 | falta custo ou sem receita |
| `roas` | GMV direto ÷ gasto | 2 | sem gasto |
| `breakEvenRoas` | receita ÷ (receita − produção − taxa), no produto e na variação | 1,7857 | falta custo, sem receita ou contribuição ≤ 0 |

- Um custo é **completo** com `unitCost` e `packagingCost`; `0` vale.
- O `breakEvenRoas` considera o custo de produção. Abaixo dele, o anúncio tira mais do que a venda
  deixa.
- As somas são feitas em centavos; percentuais e ROAS saem com 4 casas.

## Taxa da Shopee

A taxa não é cadastrada. Cada unidade vendida paga a faixa do preço que o comprador pagou por ela.

| Preço da unidade | Percentual | Valor fixo | Exemplo |
| --- | --- | --- | --- |
| até R$ 79,99 | 20% | R$ 4,50 | 20,90 → 8,68; 79,99 → 20,50 |
| de R$ 80,00 a R$ 99,99 | 14% | R$ 16,00 | 80,00 → 27,20 |
| de R$ 100,00 a R$ 199,99 | 14% | R$ 20,00 | 100,00 → 34,00 |
| a partir de R$ 200,00 | 14% | R$ 26,00 | 200,00 → 54,00 |

```mermaid
flowchart TD
    I["item vendido"] --> Z{"preço é 0?"}
    Z -->|"sim"| N["sem taxa"]
    Z -->|"não"| F["faixa do preço da unidade"]
    F --> P["percentual x preço,<br/>ao centavo, meio centavo para cima"]
    P --> X["+ valor fixo"]
    X --> Q["x quantidade"]
    Q --> S["soma na variação e no produto"]
```

Duas unidades a R$ 25,90 pagam 2 × (5,18 + 4,50) = 19,36. Uma a 79,99 e uma a 80,00 pagam
20,50 + 27,20 = 47,70. A tabela atual vale também para vendas antigas.

## De quem é cada venda

Todo item vendido é ligado ao catálogo pelo `itemId` e pelo `modelId`.

```mermaid
flowchart TD
    V["item vendido"] --> P{"o produto está no catálogo?"}
    P -->|"não"| ND["no_data<br/>missingVariantWarning true"]
    P -->|"sim"| H{"o produto tem variações?"}
    H -->|"não"| U["atribui à variação única,<br/>qualquer que seja o modelId"]
    H -->|"sim"| C{"o modelId é conhecido?"}
    C -->|"sim"| N["normal"]
    C -->|"não"| ND
    U --> Z{"preço é 0?"}
    N --> Z
    Z -->|"sim"| CB["fica em comboItems,<br/>fora de units, receita e custo"]
    Z -->|"não"| S["entra em units e revenue"]
```

### Tabela de decisão do `modelId` desconhecido

Esta tabela é regra, não acidente. A primeira linha é uma exceção de propósito: **não a "corrija"**.

| Produto tem variações? | `modelId` conhecido? | Resultado |
| --- | --- | --- |
| Não (variação única) | não importa | atribui à variação única |
| Sim | sim | normal |
| Sim | não | `no_data` e `missingVariantWarning: true` |

Quem decide é o tipo do produto (`hasModel` no catálogo), não a quantidade de variações cadastradas.
Um produto que não está no catálogo também fica `no_data` com `missingVariantWarning: true`. Isso
dura até a venda sair do período (no máximo 90 dias) ou o catálogo passar a conhecer o `modelId`.

### Itens a preço 0

Todo item vendido com preço 0 (combo ou brinde) fica fora de `units`, receita e custo, aparece em
`comboItems` e deixa o produto com `complete: false`. O custo de produzi-lo não entra no lucro. Para
o diagnóstico de estoque parado, ele **conta como venda**.

## De quem é cada gasto em ads

```mermaid
flowchart TD
    C["campanha"] --> Q{"quantos produtos ela tem?"}
    Q -->|"exatamente 1"| P["o gasto é do produto,<br/>sem divisão entre variações"]
    Q -->|"2 ou mais"| U["unattributedAdsExpense,<br/>sem rateio"]
    Q -->|"nenhum"| U
```

Campanha ativa, pausada, encerrada ou fora da listagem: o dinheiro já foi gasto e entra na conta.

## Estados

```mermaid
flowchart TD
    I["produto"] --> C{"está no catálogo e toda variação<br/>ativa ou vendida tem custo completo?"}
    C -->|"não"| ND["no_data"]
    C -->|"sim"| U{"vendeu alguma unidade<br/>com preço no período?"}
    U -->|"não"| A{"gastou em ads?"}
    A -->|"sim"| L["loss"]
    A -->|"não"| NS["no_sales"]
    U -->|"sim"| M{"margem"}
    M -->|"20% ou mais"| H["healthy"]
    M -->|"de 0% a menos de 20%"| W["warning"]
    M -->|"abaixo de 0%"| L
```

| `status` | Quando |
| --- | --- |
| `no_data` | variação ativa ou vendida sem custo completo, ou produto fora do catálogo |
| `healthy` | margem de 20% ou mais |
| `warning` | margem de 0% a menos de 20% |
| `loss` | margem negativa, ou nenhuma unidade vendida com gasto em ads |
| `no_sales` | nenhuma unidade vendida e nenhum gasto em ads |

A classificação usa o valor em centavos, antes de arredondar a margem. O estado não é gravado: é
recalculado a cada requisição.

Em um produto `no_data`, `productionCost`, `shopeeFee`, `netProfit`, `marginPct` e `breakEvenRoas`
vêm `null`; `units`, `revenue`, `adsExpense` e `roas` continuam. `missingCosts` lista o que falta, e
`inCatalog: false` marca a variação que não está no catálogo.

## Dados completos

`complete: false` quer dizer "estes números ainda podem mudar". Eles continuam sendo mostrados.

```mermaid
flowchart TD
    S["produto, num período"] --> A{"pedidos cobrem o período<br/>e não há pedido com falha pendente?"}
    A -->|"não"| F["complete false"]
    A -->|"sim"| B{"ads cobrem todos os dias?"}
    B -->|"não"| F
    B -->|"sim"| C{"há campanha de produto desconhecido<br/>com gasto ou falha no período?"}
    C -->|"sim"| F
    C -->|"não"| D{"campanha deste produto com falha no período<br/>ou configuração não relida?"}
    D -->|"sim"| F
    D -->|"não"| E{"vendeu item a preço 0?"}
    E -->|"sim"| F
    E -->|"não"| T["complete true"]
```

| Motivo | Por que importa |
| --- | --- |
| dias de pedidos não cobertos ou pedido com falha | pode faltar venda |
| dias de ads não cobertos | pode faltar gasto |
| campanha de produto desconhecido (configuração nunca lida) com gasto, ou com desempenho que falhou | o gasto pode ser de qualquer produto: **todos** ficam incompletos |
| campanha do produto com desempenho que falhou | pode faltar gasto dele |
| configuração de campanha listada do produto não relida no último sync que a pediu | o status pode estar velho: ela pode já estar pausada |
| item a preço 0 | receita e custo não cobrem tudo o que saiu |

O `complete` do topo da resposta (lista, resumo, alertas, relatório) também fica falso se qualquer
produto está incompleto ou se **qualquer** campanha tem falha no período ou configuração não lida.
No detalhe de um produto, o do topo é o do próprio produto.

`ordersSyncedAt`, `adsSyncedAt` e `catalogSyncedAt` dizem de quando é cada fonte. Se uma campanha
falha em todos os syncs, o produto dela continua incompleto: veja `GET /marketing/sync/logs`.

## Diagnósticos

Só são gerados com base no que está gravado. Um produto pode ter vários.

```mermaid
flowchart TD
    P["produto"] --> K{"status é no_data?"}
    K -->|"sim"| MC["missing_cost"]
    K -->|"não"| E["pode ter<br/>selling_at_loss<br/>ads_over_margin<br/>roas_below_break_even"]
    P --> R{"complete no período<br/>e nos últimos 30 dias?"}
    R -->|"não"| X["nenhum dos três ao lado"]
    R -->|"sim"| T["pode ter<br/>ads_not_converting<br/>stale_stock<br/>positive_trend"]
```

`positive_trend` também depende de custo; `ads_not_converting` e `stale_stock` não.

| `code` | Severidade | Condição | Diagnóstico | Recomendação | Omitido com dados incompletos |
| --- | --- | --- | --- | --- | --- |
| `ads_not_converting` | critical | campanhas ativas e listadas do produto gastaram nos últimos 30 dias sem pedido direto | Campanha gastando sem converter | Pause o anúncio deste produto | sim |
| `selling_at_loss` | critical | houve venda e a margem é negativa | Produto vendido com prejuízo | Revise o preço ou reduza custos de produção | não |
| `ads_over_margin` | warning | gasto em ads maior que 0 e maior que a contribuição | Gasto em ads maior que lucro de produção | Reduza o orçamento de ads ou aumente o preço | não |
| `roas_below_break_even` | warning | com receita e gasto, ROAS menor que o de equilíbrio, ou contribuição ≤ 0 | ROAS abaixo do ponto de equilíbrio | Cada venda via ad está gerando prejuízo | não |
| `stale_stock` | warning | produto ativo, sincronizado nos últimos 7 dias, com estoque e sem venda em 30 dias | Produto sem vendas com estoque parado | Revise o preço ou pause a produção | sim |
| `missing_cost` | warning | produto `no_data` | Custo de produção não cadastrado | Cadastre os custos para habilitar a análise | não |
| `positive_trend` | info | margem de 40% ou mais e ROAS dos últimos 7 dias maior que o dos últimos 30, ambos com gasto | Produto saudável com tendência positiva | Candidato a aumentar investimento em ads | sim |

Com `missingVariantWarning: true`, a recomendação de `missing_cost` passa a ser "Sincronize o
catálogo; se a variação não existe mais na Shopee, o custo não pode ser cadastrado".

Os diagnósticos vêm ordenados: `critical`, depois `warning`, depois `info`.

## Lista, resumo, alertas e relatório

```mermaid
flowchart TD
    A["produtos ativos do catálogo"] --> L["produtos analisados"]
    B["inativos ou fora do catálogo<br/>com venda ou gasto no período"] --> L
    L --> LS["lista<br/>netProfit crescente, sem lucro no fim"]
    L --> SM["resumo<br/>somas e contagem por estado"]
    L --> AL["alertas<br/>só com critical ou warning"]
    L --> RP["relatório<br/>todos, com variações"]
    SM --> RP
```

- **Lista:** `status` filtra antes de paginar. Os produtos sem lucro calculado vão para o fim, por
  receita decrescente. `pageSize` padrão 20, máximo 100.
- **Alertas:** primeiro os prejuízos, do maior ao menor; depois maior gasto em ads, maior receita e
  `itemId`. Um produto só com `positive_trend` não entra.
- **Resumo:** `totals` é a loja inteira; `known` e `profitKnown` são só os produtos com custo;
  `profitKnown` **não** desconta `unattributedAdsExpense`; os produtos `no_data` ficam em
  `productsWithoutCost`. Sem nenhum produto com custo, `profitKnown` e `marginPct` são `null`, não
  zero.
- **Relatório:** o resumo e todos os produtos num JSON só, com `legend` explicando cada campo e
  `limitations`. Serve para ler ou colar numa IA.

## Exemplo da loja inteira

| Produto | Receita | Ads | Lucro | Estado |
| --- | --- | --- | --- | --- |
| 100 | 500 | 80 | 200 | `healthy` |
| 200 | 50 | 78 | −50 | `loss` |
| 300 (sem custo) | 100 | 7 | `null` | `no_data` |
| 400 | 0 | 0 | 0 | `no_sales` |
| campanhas sem produto único | | 30 | | |

| Campo do resumo | Conta | Valor |
| --- | --- | --- |
| `totals.revenue` | todos os produtos | 650 |
| `totals.adsExpense` | 80 + 78 + 7 + 30 | 195 |
| `known.revenue` | sem o 300 | 550 |
| `known.adsExpense` | sem o 300 | 158 |
| `profitKnown` | 200 + (−50) + 0 | 150 |
| `marginPct` | 150 ÷ 550 | 0,2727 |
| `unattributedAdsExpense` | campanhas sem produto único | 30 |
| `productsWithoutCost` | o produto 300 | 1 item |

Descontando o gasto sem produto, os produtos com custo deixam 150 − 30 = 120. O resultado do produto
300 continua desconhecido.

## Simulação de um produto novo

`GET /profitability/simulation` faz a conta de **uma venda** de um produto que ainda não está na loja:
não lê catálogo, pedidos nem ads e não grava nada. É a mesma conta do lucro real, com uma venda só.

```mermaid
flowchart LR
    I["preço, custo, embalagem, margem alvo"] --> F["taxa: unitFeeCents"]
    I --> C["lucro por venda = preço - taxa - custo - embalagem"]
    F --> C
    C --> B["ROAS de equilíbrio: breakEven(preço, lucro)"]
    C --> T["ROAS alvo: preço / (lucro - margem alvo x preço)"]
    I --> M["preço mínimo: menor preço de cada faixa de taxa que chega à margem alvo"]
```

- `sellsAtLoss` é verdadeiro quando o lucro por venda é zero ou negativo; os dois ROAS ficam `null`.
- O preço mínimo procura faixa por faixa, da mais barata para a mais cara, porque a taxa sobe de
  patamar em R$ 80, R$ 100 e R$ 200 e o lucro cai nesses saltos.
- A decisão e o porquê estão na [ADR-033](../adrs/ADR-033-rascunho-de-produto-novo.md).

## O que a conta não sabe

- A taxa é estimada pela tabela de faixas; o repasse real exige uma permissão que o app não tem.
- O custo de hoje vale para vendas passadas.
- Vouchers, frete e devoluções posteriores não entram.
- O gasto em ads é informado por produto e não é dividido por variação.
- Item vendido a preço 0 fica fora da receita e do custo.
- Um anúncio criado há menos de 30 dias pode aparecer como estoque parado.

## Comportamentos que surpreendem

- Com `period=7d`, um produto inativo ou fora do catálogo cuja campanha só gastou entre 8 e 30 dias
  atrás não aparece, e por isso não recebe `ads_not_converting`.
- Um produto fora do catálogo com gasto em ads e sem venda fica `no_data`, com `missingCosts` vazio
  e a recomendação que fala de variação.
- Com `missingVariantWarning: true`, a recomendação de sincronizar o catálogo aparece no lugar da de
  cadastrar custos, mesmo que também falte custo em variações que estão no catálogo.
- Em produto sem variações, vendas de `modelId` antigos também vão para a variação única e usam o
  custo dela.
- Um prejuízo muito pequeno sobre uma receita grande mostra `marginPct: 0` com `status: loss`.

## Onde está cada regra no código

Os caminhos partem de `src/modules/profitability`.

| Regra | Arquivo |
| --- | --- |
| quais produtos entram e montagem da análise | `domain/analysis.ts` |
| contas de receita, custo, taxa, lucro e estado | `domain/profit.ts` |
| ligação da venda à variação e itens a preço 0 | `domain/sales.ts` |
| tabela de faixas da taxa da Shopee | `domain/shopee-fee.ts` |
| simulação de uma venda de produto novo | `domain/unit-simulation.ts` |
| dono do gasto em ads | `domain/ad-attribution.ts` |
| `complete` | `domain/completeness.ts` |
| diagnósticos | `domain/diagnosis.ts` |
| ordem da lista e dos alertas | `domain/ordering.ts` |
| resumo | `domain/summary.ts` |
| legenda e limitações do relatório | `domain/report.ts` |
| período | `domain/period.ts` |
| centavos e arredondamento | `domain/money.ts` |
| leitura dos outros módulos | `infra/sources/module.shop-data.reader.ts` |
| rotas e validação | `interface/` |

As regras são testadas nos arquivos `*.spec.ts` dentro de `domain/` e `application/`; as rotas, em
`test/profitability-*.e2e-spec.ts`.

Decisões: [ADR-022](../adrs/ADR-022-profitability-sem-tabela.md),
[ADR-023](../adrs/ADR-023-leitura-entre-modulos.md) e
[ADR-024](../adrs/ADR-024-contrato-de-profitability.md).
