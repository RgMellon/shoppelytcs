# Fluxo e regras de Profitability

Como o módulo `profitability` calcula o lucro. Ele não tem tabela, não grava nada e não chama a
Shopee: lê o que os syncs de catálogo, pedidos e ads já gravaram e calcula a cada requisição.

## Caminho de uma requisição

```mermaid
sequenceDiagram
    participant C as Cliente
    participant P as modules/profitability
    participant K as modules/catalog
    participant O as modules/orders
    participant A as modules/ads
    C->>P: 1. GET /profitability/...
    P->>K: 2. produtos, custos e estoque
    P->>O: 3. vendas e cobertura
    P->>A: 4. gasto em ads e cobertura
    P->>P: 5. cálculo e diagnóstico
    P-->>C: 6. JSON
```

| Rota | Para quê |
| --- | --- |
| `GET /profitability/products?period=&status=` | todos os produtos, do menor lucro ao maior |
| `GET /profitability/products/:itemId?period=` | um produto, variação por variação |
| `GET /profitability/summary?period=` | a loja inteira |
| `GET /profitability/alerts?period=` | o que precisa de ação, por impacto |
| `GET /profitability/report?period=&format=json` | tudo junto, com legenda e limitações |

`period` é `7d`, `30d` (padrão) ou `90d`, em **dias fechados** de São Paulo terminando ontem. Os
resumos de pedidos e de ads incluem hoje, então os números diferem; toda resposta traz
`periodEnd: "yesterday"` e `note: "shopee_summary_includes_today"`.

## Antes de ler os números

1. Sincronizar o catálogo (`POST /catalog/sync`) e cadastrar os custos.
2. Sincronizar pedidos (`POST /orders/sync`, até 90 dias).
3. Sincronizar ads (`POST /ads/sync`). Como o período termina ontem e o sync de ads conta hoje,
   `30d` pede `days` de pelo menos 31, e `90d`, de pelo menos 91.

Um sync de pedidos de 90 dias começa no meio do dia D-90: o período `90d` só fica completo a partir
do dia seguinte, com o job diário.

## Contas

| Campo | Conta | Exemplo (10 un. a R$ 50, custos 8 + 1,50 + 2 + 0,50, taxa 20%, ads R$ 80) | Vem `null` quando |
| --- | --- | --- | --- |
| `units` | unidades vendidas com preço maior que 0 | 10 | nunca |
| `revenue` | preço com desconto × quantidade | 500 | nunca |
| `productionCost` | (filamento + energia + embalagem + reserva de falha) × unidades | 120 | falta custo |
| `shopeeFee` | percentual da variação × receita dela, arredondado por variação | 100 | falta custo |
| `contributionProfit` | receita − produção − taxa (por variação) | 280 | falta custo |
| `adsExpense` | gasto das campanhas do produto | 80 | nunca |
| `netProfit` | receita − produção − taxa − ads | 200 | falta custo |
| `marginPct` | lucro ÷ receita, fração | 0,4 | falta custo ou sem receita |
| `roas` | GMV direto ÷ gasto | com GMV 160: 2 | sem gasto |
| `breakEvenRoas` | receita ÷ (receita − produção − taxa), no produto e na variação | 1,7857 | falta custo, sem receita ou contribuição ≤ 0 |

Reserva de falha vazia conta como 0. Venda é o mesmo conjunto de status de `GET /orders/summary`.

## Estados

| `status` | Quando |
| --- | --- |
| `no_data` | variação ativa ou vendida sem custo completo, ou venda de algo fora do catálogo |
| `healthy` | margem de 20% ou mais |
| `warning` | margem de 0% a menos de 20% |
| `loss` | margem negativa, ou nenhuma unidade vendida com gasto em ads |
| `no_sales` | nenhuma unidade vendida e nenhum gasto em ads |

## `modelId` desconhecido

Esta tabela é regra, não acidente. A primeira linha é uma exceção de propósito: **não a "corrija"**.

| Produto tem variações? | `modelId` conhecido? | Resultado |
| --- | --- | --- |
| Não (variação única) | não importa | atribui à variação única |
| Sim | sim | normal |
| Sim | não | `no_data` e `missingVariantWarning: true` |

Quem decide é o tipo do produto (`hasModel` no catálogo), não a quantidade de variações cadastradas.
Um produto que não está no catálogo também fica `no_data` com `missingVariantWarning: true`, até a
venda sair do período.

## Ads

- Campanha com exatamente um produto: o gasto é dele, esteja ativa, pausada, encerrada ou fora da
  listagem.
- Campanha sem produto ou com mais de um: vai para `unattributedAdsExpense`, sem rateio.
- O gasto não é dividido entre variações.

## Itens a preço 0

Todo item vendido com preço 0 (combo ou brinde) fica fora de `units`, receita e custo, aparece em
`comboItems` e deixa o produto com `complete: false`. O custo de produzi-lo não entra no lucro.

## Dados completos

`complete` de um produto é verdadeiro quando:

- os dias do período estão cobertos em pedidos e em ads;
- não há pedido com falha pendente;
- nenhuma campanha dele tem falha pendente no período;
- a configuração das campanhas dele (status e produto) foi lida no último sync que as pediu: sem
  isso o status pode estar velho, e ninguém é mandado pausar o que já pode estar parado;
- não há campanha de produto desconhecido (configuração nunca lida) com gasto no período, ou com
  desempenho que falhou nele: o gasto pode ser de qualquer produto;
- ele não tem item vendido a preço 0 no período.

O `complete` da resposta (lista, resumo, alertas, relatório) também fica falso se qualquer produto
está incompleto ou se alguma campanha tem falha ou configuração não lida.

## Diagnósticos

| `code` | Severidade | Condição | Omitido com dados incompletos |
| --- | --- | --- | --- |
| `ads_not_converting` | critical | campanhas ativas e listadas gastaram nos últimos 30 dias sem pedido direto | sim |
| `selling_at_loss` | critical | houve venda e a margem é negativa | não |
| `ads_over_margin` | warning | gasto em ads maior que a contribuição | não |
| `roas_below_break_even` | warning | com receita e gasto, ROAS menor que o de equilíbrio, ou contribuição ≤ 0 | não |
| `stale_stock` | warning | produto ativo, sincronizado nos últimos 7 dias, com estoque e sem venda em 30 dias | sim |
| `missing_cost` | warning | produto `no_data` | não |
| `positive_trend` | info | margem de 40% ou mais e ROAS dos últimos 7 dias maior que o dos últimos 30 | sim |

"Incompleto", para os três omitidos, é `complete` falso no período pedido **ou** nos últimos 30 dias.
Um anúncio criado há menos de 30 dias pode aparecer como `stale_stock`.

## Resumo e alertas

- `profitKnown` soma o lucro dos produtos com custo completo e **não** desconta
  `unattributedAdsExpense`. Com lucros 200 e −50 e R$ 30 sem produto, `profitKnown` é 150.
- Os produtos sem custo ficam em `productsWithoutCost`.
- Sem nenhum produto com custo, `profitKnown` e `marginPct` são `null`, não zero.
- Alertas: produtos com diagnóstico `critical` ou `warning`; primeiro o maior prejuízo, depois o
  maior gasto em ads, a maior receita e o `itemId`.

## O que a conta não sabe

- A taxa é estimada pelo percentual cadastrado; o repasse real exige uma permissão que o app não tem.
- O custo de hoje vale para vendas passadas.
- Vouchers, frete e devoluções posteriores não entram.
