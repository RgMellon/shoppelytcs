# Índice — Histórias e Plano de Produto

## Documentos

| Arquivo | Domínio | Descrição |
|---|---|---|
| `00-database.md` | — | Modelo completo do banco de dados |
| `01-auth.md` | Auth | Login, OAuth Shopee, refresh de token |
| `02-catalog.md` | Catalog | Produtos, variações, custos de produção |
| `03-orders.md` | Orders | Pedidos, itens vendidos, resumo de vendas |
| `04-ads.md` | Ads | Campanhas, performance diária, alertas |
| `05-profitability.md` | Profitability | Margem real, diagnóstico, relatório |
| `06-shopee-api-map.md` | — | Endpoints validados na POC, limites e pegadinhas da API |

---

## Ordem de implementação

```
1. Auth          → base obrigatória
2. Catalog       → produtos + custos
3. Orders        → vendas reais
4. Ads           → performance de campanhas
5. Profitability → cruzamento e diagnóstico
```

---

## Stack

- **Backend:** NestJS + TypeScript
- **Banco:** PostgreSQL + TypeORM
- **Auth:** JWT (sistema) + OAuth HMAC-SHA256 (Shopee)
- **Frontend:** a definir — .md de contrato de API será gerado separadamente

---

## O que vem da POC

| POC | Produto |
|---|---|
| Fluxo OAuth + assinatura HMAC | `ShopeeAuthService` no módulo Auth |
| `order.service.js` | `ShopeeOrderApiService` no módulo Orders |
| `performance.service.js` | `ShopeeAdsApiService` no módulo Ads |
| Janelas de 15 dias (orders) | Encapsulado no `OrderSyncService` |
| Janelas de 30 dias (ads) | Encapsulado no `AdSyncService` |
| Retry + backoff de ads | Encapsulado no `ShopeeAdsApiService` |
| Limitações conhecidas da API | Documentadas nos services |

---

## Limitações conhecidas da API Shopee (validadas na POC)

- Faturamento líquido real não disponível — requer `finance/get_escrow_detail` (permissão separada)
- Desempenho por palavra-chave — endpoint não existe na API v2 BR (404)
- Campanhas NPA separadas — não existem como tipo separado na API, retornam junto com `ad_type=manual`
- Configurações de campanha (`get_product_level_campaign_setting_info`) — retorna erro em todos os formatos
- Bid atual, orçamento diário e meta de ROAS por campanha — não expostos via API de desempenho
- `sold` e `rating` de produto — não disponíveis via Seller API v2
