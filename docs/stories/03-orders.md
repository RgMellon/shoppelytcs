# Domínio: Orders

## Contexto
Pedidos e itens vendidos sincronizados da Shopee.
Base para calcular receita real por produto e por variação.
A API da Shopee limita janelas de busca a 15 dias — o sync cuida disso automaticamente.

## Regras de sincronização automática
- Um job diário roda às **02:00** para garantir que o dia anterior já fechou na Shopee
- A janela de sync é sempre **D-7 até D-1** para cobrir atualizações retroativas (ex: pedido cancelado após a venda)
- O `order_sn unique` protege contra duplicatas no reprocessamento
- Se o job falhar um dia, na próxima execução o D-7 preenche o gap automaticamente

---

## História 1 — Sincronização de pedidos

**Como** usuário autenticado com loja conectada
**Quero** sincronizar meus pedidos da Shopee
**Para** ter o histórico de vendas no sistema

### Critérios de aceite
- Consigo sincronizar pedidos de um período (ex: últimos 30, 60, 90 dias)
- O sistema divide automaticamente em janelas de 15 dias (limite da API Shopee)
- Pedidos já existentes são atualizados se o status mudou (ex: SHIPPED → COMPLETED)
- Cada pedido traz seus itens com quantidade, preço e variação
- Sei quantos pedidos foram encontrados e salvos após cada sync
- Erros parciais não abortam o sync inteiro — são logados e o sync continua

### Tasks
- [ ] Criar entidade `Order` com TypeORM
- [ ] Criar entidade `OrderItem` com TypeORM
- [ ] Criar entidade `OrderSyncLog` com TypeORM
- [ ] Criar migrations `create_orders_table`, `create_order_items_table`, `create_order_sync_logs_table`
- [ ] Implementar `ShopeeOrderApiService` — encapsula `get_order_list` com janelas de 15 dias e `get_order_detail` com chunks de 50
- [ ] Implementar `OrderSyncService` — orquestra sync, faz upsert de pedidos e itens, salva log
- [ ] Implementar `POST /orders/sync` — body: `{ days: 30 }`, dispara sync, retorna log
- [ ] Implementar `GET /orders/sync/logs` — histórico de sincronizações
- [ ] Respeitar rate limit: 120ms entre chamadas
- [ ] Testes unitários: janelas de 15 dias, upsert de pedido existente, log de erro parcial

---

## História 2 — Consulta de pedidos e resumo de vendas

**Como** usuário
**Quero** consultar meus pedidos e ver um resumo de vendas por período
**Para** entender meu volume de vendas

### Critérios de aceite
- Consigo listar pedidos com filtro por status e período
- Consigo ver os itens de um pedido específico
- Consigo ver um resumo de vendas: total de pedidos, unidades vendidas, receita bruta por período
- Resumo disponível para 7d, 30d e 90d
- Apenas pedidos com status válido são contabilizados: COMPLETED, SHIPPED, PROCESSED, READY_TO_SHIP
- Pedidos CANCELLED e IN_CANCEL são excluídos do resumo

### Tasks
- [ ] Implementar `GET /orders` — lista com paginação, filtro por status e período
- [ ] Implementar `GET /orders/:orderSn` — detalhe com itens
- [ ] Implementar `GET /orders/summary?period=30d` — resumo agregado por período
- [ ] Implementar `OrderQueryService` — queries de agregação por item_id, model_id e período
- [ ] Testes unitários: filtro por status, cálculo de receita, exclusão de cancelados

---

## Tabelas deste domínio
- `orders`
- `order_items`
- `order_sync_logs`

> Detalhes das colunas em `00-database.md`
