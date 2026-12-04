# Shopee API Map — Guia completo de integração

Tudo que foi descoberto e validado na POC para replicar a integração com a Shopee Open API v2 do zero.

---

## 1. Configuração inicial

### Variáveis de ambiente obrigatórias

```env
SHOPEE_PARTNER_ID=        # ID numérico do parceiro (obtido no Shopee Open Platform)
SHOPEE_PARTNER_KEY=       # Chave secreta do parceiro (usada para assinar requisições)
SHOPEE_REDIRECT_URL=http://localhost:3000/callback  # URL de callback do OAuth
SHOPEE_API_BASE_URL=https://partner.shopeemobile.com
PORT=3000
```

> `SHOPEE_PARTNER_ID` e `SHOPEE_PARTNER_KEY` são obtidos ao criar um app no [Shopee Open Platform](https://open.shopee.com).
> Para sandbox, usar `https://partner.test-stable.shopeemobile.com` como base URL.

---

## 2. Assinatura HMAC-SHA256

Toda requisição exige uma assinatura. O algoritmo varia conforme o nível de acesso:

### Partner-level (sem access_token)
Usado em: endpoints de auth, geração de URL OAuth
```
base_string = partner_id + api_path + timestamp
sign = HMAC-SHA256(base_string, partner_key) → hex
```

### Shop-level (com access_token + shop_id)
Usado em: todos os endpoints de produto, pedido e ads
```
base_string = partner_id + api_path + timestamp + access_token + shop_id
sign = HMAC-SHA256(base_string, partner_key) → hex
```

### Main-account-level (com access_token + main_account_id)
Usado em: `merchant/get_merchant_info`
```
base_string = partner_id + api_path + timestamp + access_token + main_account_id
sign = HMAC-SHA256(base_string, partner_key) → hex
```

### Implementação de referência

```js
import crypto from 'crypto';

function generateSignature(apiPath, timestamp, accessToken = null, shopId = null, mainAccountId = null) {
  let baseString = `${partnerId}${apiPath}${timestamp}`;

  if (accessToken && mainAccountId) {
    baseString += `${accessToken}${mainAccountId}`;
  } else if (accessToken && shopId) {
    baseString += `${accessToken}${shopId}`;
  }

  return crypto.createHmac('sha256', partnerKey).update(baseString).digest('hex');
}

function getTimestamp() {
  return Math.floor(Date.now() / 1000); // Unix timestamp em segundos
}
```

> ⚠️ `timestamp` deve ser Unix em **segundos** (não milissegundos). A Shopee rejeita requisições com timestamp muito defasado do horário atual.

---

## 3. Fluxo OAuth completo

O fluxo tem dois sabores: **shop-level** (acesso direto a uma loja) e **main-account** (acesso à conta principal, depois troca por token de loja).

### Passo 1 — Gerar URL de autorização

```
GET /api/v2/shop/auth_partner
```

Parâmetros (query string):
```
partner_id=<id>
timestamp=<unix>
sign=<hmac_partner_level>
redirect=<SHOPEE_REDIRECT_URL>
```

Redirecionar o usuário para essa URL. A Shopee exibe a tela de autorização.

### Passo 2 — Receber o callback

A Shopee redireciona para `SHOPEE_REDIRECT_URL` com:
- `code` — código de autorização (uso único, expira rápido)
- `shop_id` — se o usuário autorizou uma loja específica
- `main_account_id` — se o usuário autorizou via conta principal

> ⚠️ A Shopee pode retornar `shop_id` **ou** `main_account_id`, nunca os dois. Tratar ambos os casos.

### Passo 3 — Trocar code por tokens

```
POST /api/v2/auth/token/get
```

Body shop-level:
```json
{ "code": "<code>", "shop_id": 123456, "partner_id": 789 }
```

Body main-account:
```json
{ "code": "<code>", "main_account_id": 123456, "partner_id": 789 }
```

Query params (assinatura partner-level):
```
partner_id, timestamp, sign
```

Resposta:
```json
{
  "access_token": "...",
  "refresh_token": "...",
  "expire_in": 14400
}
```

> `expire_in` é em segundos. Token shop-level expira em ~4h. Salvar `expires_at = now + expire_in`.

### Passo 4 (apenas main-account) — Trocar por token de loja

Se o OAuth retornou `main_account_id`, o token obtido é de conta principal e **não funciona** em endpoints de loja (produto, pedido, ads). É necessário trocar por um token shop-level:

```
POST /api/v2/auth/access_token/get
```

Body:
```json
{ "refresh_token": "<refresh>", "shop_id": 123456, "partner_id": 789 }
```

Retorna novo `access_token` e `refresh_token` escopados para aquela loja.

### Passo 5 — Renovar token (refresh)

```
POST /api/v2/auth/access_token/get
```

Body:
```json
{ "refresh_token": "<refresh>", "shop_id": 123456, "partner_id": 789 }
```

> Renovar quando faltar menos de 30 minutos para `expires_at`. O interceptor HTTP deve detectar erro de token expirado e fazer refresh automático antes de retentar.

---

## 4. Domínio: Catalog

### `GET /api/v2/product/get_item_list`
Lista IDs de produtos (não traz detalhes).

Parâmetros:
```
offset=0
page_size=100        # máx 100
item_status=NORMAL   # NORMAL | BANNED | DELETED | UNLIST
```

Retorna: `{ response: { item: [{ item_id }], total_count, has_next_page } }`

> Paginar incrementando `offset` até `has_next_page = false`.

### `GET /api/v2/product/get_item_base_info`
Detalhes de até **50 produtos por chamada**.

Parâmetros:
```
item_id_list=123,456,789   # separado por vírgula, máx 50
```

Retorna por item: `item_id`, `item_name`, `item_status`, `has_model`, `price_info[]`, `stock_info_v2`

> ⚠️ `sold` e `rating` **não estão disponíveis** via Seller API v2 — os campos retornam `null`.

### `GET /api/v2/product/get_model_list`
Variações de um produto.

Parâmetros:
```
item_id=123456
```

Retorna: `model[]` com `model_id`, `model_name`, `price_info[]`, `stock_info[]`

---

## 5. Domínio: Orders

### `GET /api/v2/order/get_order_list`
Lista pedidos por janela de tempo.

Parâmetros:
```
time_range_field=create_time   # create_time | update_time
time_from=<unix>
time_to=<unix>                 # máx 15 dias de diferença
page_size=100                  # máx 100
cursor=                        # string opaca para paginação (vazio na primeira chamada)
response_optional_fields=order_status
order_status=COMPLETED         # opcional — filtra por status
```

Retorna: `{ order_list: [{ order_sn, order_status }], more, next_cursor }`

> ⚠️ **Janela máxima: 15 dias** por chamada. Para períodos maiores, dividir em janelas de 15 dias e iterar.
> Paginação via `cursor` — usar `next_cursor` da resposta anterior até `more = false`.
> Rate limit: 10 req/s → delay de **120ms** entre chamadas.

### `GET /api/v2/order/get_order_detail`
Detalhes completos de até **50 pedidos por chamada**.

Parâmetros:
```
order_sn_list=SN1,SN2,...      # separado por vírgula, máx 50
response_optional_fields=item_list,buyer_info,pay_time,invoice_data
```

Campos disponíveis na resposta:
```
order_sn, order_status, create_time, update_time, pay_time,
total_amount, buyer_paid_amount, estimated_shipping_fee,
item_list[]:
  item_id, model_id, model_name, item_name,
  model_quantity_purchased, model_discounted_price, model_original_price
```

> ⚠️ `seller_net_amount`, `platform_fee`, `commission_fee` e `transaction_fee` **não estão disponíveis** aqui.
> Requerem `GET /api/v2/finance/get_escrow_detail` com permissão `finance` separada — não implementado.
> Rate limit: 10 req/s → delay de **120ms** entre chamadas.

---

## 6. Domínio: Ads

> Permissão necessária no app: **Ads**

### `GET /api/v2/ads/get_product_level_campaign_id_list`
Lista IDs de campanhas de produto.

Parâmetros:
```
page_size=100          # máx 100
page_number=1          # começa em 1 (não em 0)
campaign_status=       # ongoing | paused | ended | scheduled (opcional)
```

Retorna: `{ campaign_list: [{ campaign_id, ad_type }], has_next_page }`

> ⚠️ `ad_type` — a documentação descreve inteiros (1=CPC, 2=GMV Max Auto, 3=GMV Max ROAS).
> A **API BR retorna a string `"manual"` para todas as campanhas** testadas (66 campanhas validadas).
> Ignorar o mapeamento numérico da documentação.

### `GET /api/v2/ads/get_product_campaign_daily_performance`
Performance diária de campanhas de produto (inclui GMV Max).

Parâmetros:
```
campaign_id_list=<id>          # ⚠️ aceita EXATAMENTE 1 campaign_id por chamada
start_date=DD-MM-YYYY          # ⚠️ formato DD-MM-YYYY (não YYYY-MM-DD)
end_date=DD-MM-YYYY            # máx 30 dias de diferença
```

Retorna: `{ campaign_list: [{ campaign_id, ad_type, campaign_placement, ad_name, metrics_list[] }] }`

`metrics_list[]` por dia:
```
date, impression, clicks, ctr, expense,
direct_order, direct_gmv, direct_roi,   # roi = ROAS
broad_order, broad_gmv, broad_roi,
direct_cir, broad_cir,                  # cir = ACOS (cost-income ratio)
cr, cpc, cpdc                           # cpdc = custo por conversão direta
```

> ⚠️ **1 campaign_id por chamada** — não aceita lista mesmo que a documentação sugira.
> ⚠️ **Janela máxima: 30 dias** por chamada — dividir para períodos maiores.
> Rate limit: ~5 req/s → delay de **200ms** entre chamadas + retry com backoff (1s → 3s → 9s) em rate limit errors.
> Erros de rate limit: `ads_error_rate_limit`, `error_auth`, `too_many_requests`.

### `GET /api/v2/ads/get_all_cpc_ads_daily_performance`
Performance diária agregada da loja — **somente anúncios CPC**.

Parâmetros:
```
start_date=DD-MM-YYYY
end_date=DD-MM-YYYY    # máx 30 dias
```

> ⚠️ **GMV Max NÃO está incluído** neste endpoint. Usar `get_product_campaign_daily_performance` para cobertura completa.

### `GET /api/v2/ads/get_total_balance`
Saldo de créditos de ads. Sem parâmetros adicionais.

Retorna: `{ balance: <float>, frozen_balance: <float> }`

---

## 7. Endpoints testados e descartados

| Endpoint | Motivo |
|---|---|
| `GET /api/v2/ads/get_product_level_campaign_setting_info` | Retorna erro em todos os formatos testados (GET array, GET JSON string, POST JSON body) — inutilizável |
| `GET /api/v2/finance/get_escrow_detail` | Requer permissão `finance` separada não incluída no app — retornaria `seller_net_amount` real |
| Desempenho por palavra-chave | Endpoint não existe na API v2 BR — retorna 404 |

---

## 8. Resumo por módulo

| Módulo | Endpoints |
|---|---|
| `ShopeeAuthService` | `shop/auth_partner`, `auth/token/get`, `auth/access_token/get`, `shop/get_shop_info` |
| `ShopeeProductApiService` | `product/get_item_list`, `product/get_item_base_info`, `product/get_model_list` |
| `ShopeeOrderApiService` | `order/get_order_list`, `order/get_order_detail` |
| `AdSyncService` | `ads/get_product_level_campaign_id_list`, `ads/get_product_campaign_daily_performance` |
| `AdQueryService` | `ads/get_total_balance` |

---

## 9. Tabela de limites críticos

| Regra | Detalhe |
|---|---|
| Janela orders | Máx **15 dias** por chamada — dividir automaticamente |
| Janela ads | Máx **30 dias** por chamada — dividir automaticamente |
| Chunk order detail | Máx **50** `order_sn` por chamada |
| Chunk item detail | Máx **50** `item_id` por chamada |
| Campaign performance | **1** `campaign_id` por chamada |
| Rate limit orders | 10 req/s → delay **120ms** |
| Rate limit ads | ~5 req/s → delay **200ms** + retry backoff 1s/3s/9s |
| Formato de data (ads) | **DD-MM-YYYY** — não YYYY-MM-DD |
| Timestamp | Unix em **segundos** — não milissegundos |
| `ad_type` na API BR | Sempre retorna string `"manual"` — ignorar mapeamento numérico da documentação |
| Token shop-level | Expira em ~4h — renovar quando faltar < 30min |
| `sold` e `rating` | Não disponíveis via Seller API v2 |
| Faturamento líquido | Não disponível sem permissão `finance` |
