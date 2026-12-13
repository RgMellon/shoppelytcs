# Diagnóstico do anúncio

O lojista escolhe um produto e recebe uma lista de sinais: se a Shopee bloqueou ou limitou o
anúncio, o que no anúncio está fora do padrão, como o mercado está reagindo (vendas e Ads) e como a
loja está nas metas da própria Shopee. Nada é guardado nem escrito na Shopee: cada
chamada lê de novo.

## Rota

`GET /insights/products/:itemId/diagnosis` (JWT obrigatório)

```json
{
  "itemId": "100",
  "name": "Saboneteira",
  "checkedAt": "2026-12-13T21:00:00.000Z",
  "signals": [
    {
      "pillar": "shop",
      "code": "late_shipment_rate",
      "status": "problem",
      "source": "shopee",
      "value": 6,
      "reference": { "value": 5, "comparator": "<" }
    }
  ],
  "keywords": [
    { "keyword": "saboneteira banheiro", "searchVolume": 500, "inTitle": true, "inFirst45": true }
  ],
  "reviews": [
    { "rating": 5, "text": "Chegou certinho", "date": "2026-12-06T05:46:40.000Z" }
  ]
}
```

- `keywords`: as 5 palavras de maior volume de busca entre as que a Shopee sugere para o item com
  `quality_score` 8 ou mais. `inTitle` quando todas as palavras do termo estão no título (palavra
  inteira, sem acento, sem diferença de maiúsculas); `inFirst45` quando, além disso, a primeira
  palavra do termo começa antes do 46º caractere.
- `reviews`: até 50 avaliações, mais recentes primeiro, só com nota, texto e data. O nome do
  comprador nunca sai da fonte.

| Campo | Valores |
| --- | --- |
| `pillar` | `block` (bloqueio), `listing` (anúncio), `market` (mercado), `shop` (loja) |
| `status` | `problem`, `attention`, `not_enough_data`, `ok` - a lista vem nessa ordem |
| `source` | `shopee` quando a regra é da própria Shopee; `reference` quando é um valor de referência nosso |

| Status | Quando |
| --- | --- |
| `200` | diagnóstico pronto |
| `400` | `itemId` não é um número |
| `401` | sem JWT |
| `404 product_not_found` | a loja conectada não tem o item (a Shopee responde `error_param` ou lista vazia) |
| `409`/`403` | erros de conexão com a Shopee já existentes (não conectado, reconectar, loja trocada) |
| `502 shopee_request_failed` | a Shopee não devolveu o status ou os dados base do anúncio |
| `429` | mais de 10 chamadas por minuto nas rotas do insights |

Um item fora do catálogo local (por exemplo, banido e por isso nunca sincronizado) é diagnosticado
mesmo assim, só sem os sinais de mercado e de estoque: quem diz se o item é da loja é a Shopee, chamada com a sessão da loja do usuário.

## Fluxo

```mermaid
sequenceDiagram
    participant F as Front
    participant C as InsightsController
    participant U as DiagnoseListingUseCase
    participant L as ShopeeListingSource
    participant S as SHOPEE_PACER
    participant G as ShopeeShopGateway
    participant K as PRODUCT_CATALOG
    participant P as PRODUCT_FIGURES
    participant R as Regras (domain)
    F->>C: GET /insights/products/:itemId/diagnosis
    C->>U: userId (JWT), itemId
    U->>L: read(userId, itemId)
    L->>S: espera a vez
    L->>G: GET product/get_item_violation_info
    alt error_param ou lista vazia
        L-->>U: null
        U-->>F: 404 product_not_found
    end
    L->>G: GET product/get_item_base_info
    par uma tentativa cada, esperando o pacer
        L->>G: GET product/get_attribute_tree
        L->>G: GET product/get_item_extra_info
        L->>G: GET product/get_comment
        L->>G: GET ads/get_recommended_keyword_list
        L->>G: GET account_health/get_shop_performance
    end
    L-->>U: anúncio, sem nome de comprador
    U->>K: variações e estoque, se o produto já foi sincronizado
    opt produto no catálogo
        U->>P: unidades de 7 e 30 dias; impressões, cliques e ROAS de 30 dias
    end
    U->>R: keywordMatches, blockSignals, listingSignals, marketSignals, shopSignals, bySeverity
    U-->>F: sinais, problemas primeiro, palavras-chave e avaliações
```

As leituras do status e dos dados base do anúncio tentam de novo como os syncs (exceto `error_param`, que é "não é da
sua loja"). As leituras secundárias (árvore de atributos, extra info, avaliações, palavras-chave e saúde da
loja) são tentadas uma vez: se falham, os
sinais delas saem `not_enough_data` e o resto responde normalmente.

## Sinais

| Sinal | Pilar | Fonte | Regra |
| --- | --- | --- | --- |
| `item_status` | block | shopee | `BANNED`, `SHOPEE_DELETE` → problem; `REVIEWING` (em análise), `UNLIST` (oculto pelo lojista), `SELLER_DELETE` (apagado pelo lojista) → attention; `NORMAL` → ok; valor desconhecido → attention. `value` traz todos os campos que a Shopee devolveu, menos id e nome |
| `deboost` | block | shopee | `true` → problem; `false` → ok. `value` igual ao de `item_status` |
| `title_keywords` | listing | reference | nenhuma das 5 palavras de `keywords` com `inFirst45` → attention; alguma → ok; a Shopee não sugeriu palavras (ou a leitura falhou) → not_enough_data. `value` traz as que estão nos 45 primeiros caracteres |
| `mandatory_attributes` | listing | shopee | atributo obrigatório de primeiro nível da categoria vazio no anúncio → problem, com os nomes em português; senão ok |
| `optional_attributes` | listing | reference | menos da metade dos opcionais de primeiro nível preenchida → attention; `value` `{ filled, total }` (9 de 19 → attention, 10 de 19 → ok) |
| `rating` | listing | reference | nota menor que 4,5 → attention; sem avaliações → not_enough_data |
| `photos` | listing | reference | menos de 5 fotos → attention |
| `video` | listing | reference | sem vídeo → attention |
| `stock` | listing | reference | variação ativa com estoque 0 → attention, com os nomes; produto fora do catálogo local → not_enough_data |
| `sales_30d` | market | reference | nenhuma unidade vendida nos últimos 30 dias fechados → problem; senão ok. `value` `{ units7d, units30d, views }`: as `views` da Shopee são só para exibir, a janela delas não é conhecida. Pedidos não sincronizados ou produto fora do catálogo → not_enough_data |
| `ads_ctr` | market | reference | com 300 impressões ou mais em 30 dias, cliques ÷ impressões abaixo de 1,5% → attention; menos de 300 → not_enough_data (299 → not_enough_data; 300 com 4 cliques → attention; com 5 → ok) |
| `ads_roas` | market | reference | ROAS de 30 dias abaixo do ROAS de equilíbrio → problem; sem ROAS de equilíbrio ou sem gasto → not_enough_data |
| métrica da loja (`late_shipment_rate`, `response_rate`, ...) | shop | shopee | `value` é o período atual e `reference` a meta da Shopee (`value`, `comparator`); fora da meta → problem, senão ok. Métrica sem período atual é omitida |
| `shop_performance` | shop | shopee | só aparece, como `not_enough_data`, quando a saúde da loja não pôde ser lida |

## Onde está no código

| O quê | Arquivo |
| --- | --- |
| Rota | `src/modules/insights/interface/insights.controller.ts` |
| Caso de uso | `src/modules/insights/application/use-cases/diagnose-listing.use-case.ts` |
| Regras, tipos dos sinais e tabela de referência (`REFERENCE`) | `src/modules/insights/domain/listing-diagnosis.ts` (testes em `listing-diagnosis.spec.ts`) |
| Variações e estoque | `src/modules/insights/infra/sources/catalog.product-catalog.ts` |
| Vendas, impressões, cliques e ROAS | `PRODUCT_FIGURES` → `src/modules/profitability/domain/product-figures.ts` (`adsPerformance`), com a mesma atribuição do gasto: só campanhas de um item só |
| Leitura na Shopee, só `GET` | `src/modules/insights/infra/sources/shopee.listing-source.ts` |
| e2e | `test/listing-diagnosis.e2e-spec.ts` |

Decisões e alternativas rejeitadas: [ADR-030](adrs/ADR-030-diagnostico-lido-na-shopee.md).
