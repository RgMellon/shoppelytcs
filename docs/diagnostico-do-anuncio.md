# Diagnóstico do anúncio

O lojista escolhe um produto e recebe uma lista de sinais: se a Shopee bloqueou ou limitou o
anúncio e como a loja está nas metas da própria Shopee. Nada é guardado nem escrito na Shopee: cada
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
  ]
}
```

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
| `502 shopee_request_failed` | a Shopee não devolveu o status do anúncio |
| `429` | mais de 10 chamadas por minuto nas rotas do insights |

Um item fora do catálogo local (por exemplo, banido e por isso nunca sincronizado) é diagnosticado
mesmo assim: quem diz se o item é da loja é a Shopee, chamada com a sessão da loja do usuário.

## Fluxo

```mermaid
sequenceDiagram
    participant F as Front
    participant C as InsightsController
    participant U as DiagnoseListingUseCase
    participant L as ShopeeListingSource
    participant S as SHOPEE_PACER
    participant G as ShopeeShopGateway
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
    L->>S: espera a vez
    L->>G: GET account_health/get_shop_performance (uma tentativa)
    L-->>U: status, deboost, métricas da loja
    U->>R: blockSignals, shopSignals, bySeverity
    U-->>F: sinais, problemas primeiro
```

A leitura do status do anúncio tenta de novo como os syncs (exceto `error_param`, que é "não é da
sua loja"). As leituras secundárias, como a saúde da loja, são tentadas uma vez: se falham, os
sinais delas saem `not_enough_data` e o resto responde normalmente.

## Sinais

| Sinal | Pilar | Fonte | Regra |
| --- | --- | --- | --- |
| `item_status` | block | shopee | `BANNED`, `SHOPEE_DELETE` → problem; `REVIEWING` (em análise), `UNLIST` (oculto pelo lojista), `SELLER_DELETE` (apagado pelo lojista) → attention; `NORMAL` → ok; valor desconhecido → attention. `value` traz todos os campos que a Shopee devolveu, menos id e nome |
| `deboost` | block | shopee | `true` → problem; `false` → ok. `value` igual ao de `item_status` |
| métrica da loja (`late_shipment_rate`, `response_rate`, ...) | shop | shopee | `value` é o período atual e `reference` a meta da Shopee (`value`, `comparator`); fora da meta → problem, senão ok. Métrica sem período atual é omitida |
| `shop_performance` | shop | shopee | só aparece, como `not_enough_data`, quando a saúde da loja não pôde ser lida |

## Onde está no código

| O quê | Arquivo |
| --- | --- |
| Rota | `src/modules/insights/interface/insights.controller.ts` |
| Caso de uso | `src/modules/insights/application/use-cases/diagnose-listing.use-case.ts` |
| Regras e tipos dos sinais | `src/modules/insights/domain/listing-diagnosis.ts` (testes em `listing-diagnosis.spec.ts`) |
| Leitura na Shopee, só `GET` | `src/modules/insights/infra/sources/shopee.listing-source.ts` |
| e2e | `test/listing-diagnosis.e2e-spec.ts` |

Decisões e alternativas rejeitadas: [ADR-030](adrs/ADR-030-diagnostico-lido-na-shopee.md).
