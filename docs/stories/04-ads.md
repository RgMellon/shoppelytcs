# Domínio: Ads

## Contexto
Campanhas e performance de anúncios sincronizados da Shopee.
Todos os anúncios (incluindo os chamados "Anúncios de Novos Produtos" na interface da Shopee)
retornam via o mesmo endpoint `get_product_campaign_daily_performance` com `ad_type=manual`.
Janela máxima por chamada: 30 dias. Rate limit: ~5 req/s (200ms entre chamadas).

## Regras de sincronização automática
- Um job diário roda às **02:00** para garantir que o dia anterior já fechou na Shopee
- A janela de sync é sempre **D-7 até D-1** para cobrir atualizações retroativas
- O `unique(campaign_id, date)` protege contra duplicatas no reprocessamento
- Se o job falhar um dia, na próxima execução o D-7 preenche o gap automaticamente

---

## História 1 — Sincronização de campanhas e performance

**Como** usuário autenticado com loja conectada
**Quero** sincronizar minhas campanhas e métricas de ads
**Para** ter o histórico de performance no sistema

### Critérios de aceite
- Consigo sincronizar campanhas e métricas de um período (ex: últimos 30, 60, 90 dias)
- O sistema divide automaticamente em janelas de 30 dias (limite da API Shopee)
- Campanhas já existentes são atualizadas (status, nome)
- Métricas diárias já existentes são atualizadas se re-sincronizadas
- Campanhas com erro individual não abortam o sync — são logadas e o sync continua
- Sei quantas campanhas foram encontradas, sincronizadas e falharam

### Tasks
- [ ] Criar entidade `AdCampaign` com TypeORM
- [ ] Criar entidade `AdDailyPerformance` com TypeORM
- [ ] Criar entidade `AdSyncLog` com TypeORM
- [ ] Criar migrations `create_ad_campaigns_table`, `create_ad_daily_performance_table`, `create_ad_sync_logs_table`
- [ ] Implementar `ShopeeAdsApiService` — encapsula `get_product_level_campaign_id_list`, `get_product_campaign_daily_performance`, `get_total_balance` com retry e backoff
- [ ] Implementar `AdSyncService` — orquestra sync, faz upsert de campanhas e métricas, salva log
- [ ] Implementar `POST /ads/sync` — body: `{ days: 30 }`, dispara sync, retorna log
- [ ] Implementar `GET /ads/sync/logs` — histórico de sincronizações
- [ ] Respeitar rate limit: 200ms entre chamadas, retry com backoff em rate limit errors
- [ ] Testes unitários: janelas de 30 dias, upsert de métrica existente, log de campanha com erro

---

## História 2 — Consulta de campanhas e performance

**Como** usuário
**Quero** consultar minhas campanhas e ver métricas agregadas
**Para** entender a performance dos meus anúncios

### Critérios de aceite
- Consigo listar campanhas com métricas agregadas do período selecionado
- Métricas agregadas: gasto total, impressões, cliques, CTR médio, GMV direto, ROAS direto, pedidos diretos
- Consigo ver a performance diária de uma campanha específica
- Consigo ver o saldo atual de créditos de ads
- Consigo filtrar campanhas por status (ongoing, paused, ended)
- Períodos disponíveis: hoje, 7d, 30d, 90d

### Tasks
- [ ] Implementar `GET /ads/campaigns` — lista com métricas agregadas, filtro por status e período
- [ ] Implementar `GET /ads/campaigns/:campaignId/performance` — histórico diário
- [ ] Implementar `GET /ads/balance` — busca saldo em tempo real na API Shopee
- [ ] Implementar `GET /ads/summary?period=30d` — resumo geral: gasto total, GMV total, ROAS médio
- [ ] Implementar `AdQueryService` — queries de agregação por campaign_id e período
- [ ] Testes unitários: agregação de métricas, filtro por período, campanha não encontrada

---

## História 3 — Alertas de ads

**Como** usuário
**Quero** ser alertado sobre campanhas com problemas
**Para** agir rapidamente sem precisar analisar tudo manualmente

### Critérios de aceite
- Sistema identifica campanhas com gasto > 0 e zero pedido direto nos últimos 7d
- Sistema identifica campanhas com ROAS abaixo de 1.0 nos últimos 30d
- Sistema alerta quando saldo de créditos é menor que 2 dias de gasto médio
- Alertas são retornados via endpoint, não por email (por enquanto)

### Tasks
- [ ] Implementar `AdAlertService` — lógica de detecção de anomalias
- [ ] Implementar `GET /ads/alerts` — retorna lista de alertas ativos com motivo
- [ ] Testes unitários: campanha sem conversão, ROAS baixo, saldo crítico

---

## Tabelas deste domínio
- `ad_campaigns`
- `ad_daily_performance`
- `ad_sync_logs`

> Detalhes das colunas em `00-database.md`
