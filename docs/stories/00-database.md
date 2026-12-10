# Database — Modelo de Dados

## Visão geral

PostgreSQL. Todas as tabelas usam UUID como PK. Timestamps em UTC.

---

## Domínio: Auth

### users
| Coluna | Tipo | Descrição |
|---|---|---|
| id | uuid PK | |
| email | varchar(255) unique not null | |
| password_hash | varchar(255) not null | |
| created_at | timestamptz default now() | |
| updated_at | timestamptz default now() | |

### shopee_credentials
| Coluna | Tipo | Descrição |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK → users.id | |
| shop_id | bigint not null | ID da loja na Shopee |
| access_token | text not null | |
| refresh_token | text not null | |
| expires_at | timestamptz not null | quando o access_token expira |
| created_at | timestamptz default now() | |
| updated_at | timestamptz default now() | |

---

## Domínio: Catalog

### products
| Coluna | Tipo | Descrição |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK → users.id | |
| item_id | bigint unique not null | ID do produto na Shopee |
| name | text not null | |
| status | varchar(50) | NORMAL, BANNED, DELETED, etc |
| has_model | boolean default false | tem variações? |
| synced_at | timestamptz | última sincronização |
| created_at | timestamptz default now() | |
| updated_at | timestamptz default now() | |

### product_variants
| Coluna | Tipo | Descrição |
|---|---|---|
| id | uuid PK | |
| product_id | uuid FK → products.id | |
| model_id | bigint not null | ID da variação na Shopee |
| name | varchar(255) | nome da variação (ex: "Preto", "G") |
| price | numeric(10,2) | preço atual |
| original_price | numeric(10,2) | preço original (sem desconto) |
| stock_available | int default 0 | |
| stock_reserved | int default 0 | |
| synced_at | timestamptz | |
| created_at | timestamptz default now() | |
| updated_at | timestamptz default now() | |

> unique(product_id, model_id)

### product_costs
| Coluna | Tipo | Descrição |
|---|---|---|
| id | uuid PK | |
| variant_id | uuid FK → product_variants.id unique | um custo por variação |
| filament_cost | numeric(10,2) | sem uso: o valor é calculado das gramas |
| filament_grams | numeric(10,2) | gramas de filamento por venda |
| filament_price_per_kg | numeric(10,2) | preço do quilo do filamento |
| energy_cost | numeric(10,2) | custo de energia por impressão |
| packaging_cost | numeric(10,2) | custo de embalagem |
| failure_reserve | numeric(10,2) | reserva para falhas de impressão |
| shopee_fee_pct | numeric(5,4) | sem uso: a taxa é calculada pela tabela de faixas |
| ads_cost | numeric(10,2) | custo médio de ads por unidade (opcional) |
| notes | text | observações livres |
| created_at | timestamptz default now() | |
| updated_at | timestamptz default now() | |

---

## Domínio: Orders

### orders
| Coluna | Tipo | Descrição |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK → users.id | |
| order_sn | varchar(100) unique not null | ID do pedido na Shopee |
| status | varchar(50) not null | COMPLETED, SHIPPED, CANCELLED, etc |
| total_amount | numeric(10,2) | valor total pago pelo comprador (inclui frete) |
| buyer_paid_amount | numeric(10,2) | valor pago pelo comprador |
| pay_time | timestamptz | |
| create_time | timestamptz not null | |
| update_time | timestamptz | |
| created_at | timestamptz default now() | |

### order_items
| Coluna | Tipo | Descrição |
|---|---|---|
| id | uuid PK | |
| order_id | uuid FK → orders.id | |
| item_id | bigint not null | FK lógica → products.item_id |
| model_id | bigint | FK lógica → product_variants.model_id |
| item_name | text | nome no momento da venda (snapshot) |
| model_name | varchar(255) | nome da variação no momento da venda |
| qty | int not null | |
| discounted_price | numeric(10,2) | preço unitário após desconto |
| original_price | numeric(10,2) | preço de tabela |
| created_at | timestamptz default now() | |

### order_sync_logs
| Coluna | Tipo | Descrição |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK → users.id | |
| synced_from | timestamptz not null | início do período sincronizado |
| synced_to | timestamptz not null | fim do período sincronizado |
| orders_found | int default 0 | |
| orders_saved | int default 0 | |
| status | varchar(50) | success, partial, failed |
| error | text | mensagem de erro se houver |
| created_at | timestamptz default now() | |

---

## Domínio: Ads

### ad_campaigns
| Coluna | Tipo | Descrição |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK → users.id | |
| campaign_id | bigint unique not null | ID da campanha na Shopee |
| ad_name | text | |
| ad_type | varchar(50) | "manual", "auto", "roas" |
| placement | varchar(50) | "all", "search", "discovery" |
| campaign_status | varchar(50) | ongoing, paused, ended, scheduled |
| synced_at | timestamptz | |
| created_at | timestamptz default now() | |
| updated_at | timestamptz default now() | |

### ad_daily_performance
| Coluna | Tipo | Descrição |
|---|---|---|
| id | uuid PK | |
| campaign_id | bigint FK → ad_campaigns.campaign_id | |
| date | date not null | |
| impression | int default 0 | |
| clicks | int default 0 | |
| ctr | numeric(8,6) | taxa de clique |
| expense | numeric(10,2) default 0 | gasto no dia |
| direct_order | int default 0 | pedidos diretos |
| broad_order | int default 0 | pedidos broad |
| direct_gmv | numeric(10,2) default 0 | GMV direto |
| broad_gmv | numeric(10,2) default 0 | GMV broad |
| direct_roas | numeric(8,4) | |
| broad_roas | numeric(8,4) | |
| direct_acos | numeric(8,4) | |
| broad_acos | numeric(8,4) | |
| created_at | timestamptz default now() | |

> unique(campaign_id, date)

### ad_sync_logs
| Coluna | Tipo | Descrição |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK → users.id | |
| synced_from | date not null | |
| synced_to | date not null | |
| campaigns_found | int default 0 | |
| campaigns_synced | int default 0 | |
| campaigns_failed | int default 0 | |
| status | varchar(50) | success, partial, failed |
| error | text | |
| created_at | timestamptz default now() | |

---

## Domínio: Profitability

> Sem tabelas próprias — lê de todos os outros domínios e calcula on-the-fly.
> Resultados podem ser cacheados futuramente em uma `profitability_snapshots` se performance exigir.

### profitability_snapshots (futuro)
| Coluna | Tipo | Descrição |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK → users.id | |
| item_id | bigint | |
| model_id | bigint | |
| period_start | date | |
| period_end | date | |
| revenue | numeric(10,2) | receita bruta |
| production_cost | numeric(10,2) | custo de produção total |
| shopee_fee | numeric(10,2) | taxa Shopee total |
| ads_expense | numeric(10,2) | gasto em ads |
| net_profit | numeric(10,2) | lucro real |
| margin_pct | numeric(6,4) | margem % |
| status | varchar(20) | healthy, warning, loss, no_data |
| diagnosis | text[] | array de motivos |
| calculated_at | timestamptz | |

---

## Índices recomendados

```sql
-- orders
CREATE INDEX idx_orders_user_status ON orders(user_id, status);
CREATE INDEX idx_orders_create_time ON orders(create_time);
CREATE INDEX idx_order_items_item_id ON order_items(item_id);
CREATE INDEX idx_order_items_model_id ON order_items(model_id);

-- ads
CREATE INDEX idx_ad_performance_campaign_date ON ad_daily_performance(campaign_id, date);
CREATE INDEX idx_ad_campaigns_user ON ad_campaigns(user_id);

-- catalog
CREATE INDEX idx_products_user ON products(user_id);
CREATE INDEX idx_product_variants_product ON product_variants(product_id);
```
