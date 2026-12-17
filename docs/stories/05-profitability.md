# Domínio: Profitability

> A taxa por percentual cadastrado descrita aqui foi substituída pela tabela de faixas. As contas
> atuais estão em [profitability-fluxo.md](../fluxos/profitability-fluxo.md).

## Contexto
Coração do sistema. Cruza dados de todos os outros domínios para calcular lucro real por produto e variação.
Não tem tabelas próprias na v1 — lê de Catalog, Orders e Ads e calcula on-the-fly.
Classifica cada produto em um estado e gera diagnóstico com motivo e recomendação.

---

## Fórmulas de cálculo

```
receita_bruta     = qty_vendida × preco_medio_venda
custo_producao    = (unit_cost + packaging_cost) × qty_vendida
taxa_shopee       = tabela de faixas pelo preço de cada venda (ver profitability-fluxo.md)
gasto_ads         = soma de expense do AdDailyPerformance no período para campanhas do produto
lucro_real        = receita_bruta - custo_producao - taxa_shopee - gasto_ads
margem_pct        = lucro_real / receita_bruta × 100
roas_equilibrio   = 1 / (1 - shopee_fee_pct)
```

## Estados possíveis por produto

| Estado | Condição |
|---|---|
| ✅ healthy | margem_pct >= 20% |
| ⚠️ warning | margem_pct >= 0% e < 20% |
| ❌ loss | margem_pct < 0% |
| 🔍 no_data | custo não cadastrado para alguma variação |

---

## História 1 — Margem por produto

**Como** usuário
**Quero** ver a margem real de cada produto
**Para** saber quais estão me dando lucro e quais estão no prejuízo

### Critérios de aceite
- Consigo ver por produto: receita bruta, custo de produção, taxa Shopee, gasto em ads, lucro real e margem %
- Cada produto tem um estado: healthy, warning, loss, no_data
- Produtos sem custo cadastrado aparecem com estado `no_data` e indicam quais variações estão faltando
- Consigo filtrar por estado (ex: só os que estão em loss)
- Consigo escolher o período de análise: 7d, 30d, 90d
- Cálculo é feito por variação e agregado no nível do produto

### Tasks
- [ ] Implementar `ProfitabilityCalculatorService` — recebe item_id + período, busca dados dos outros domínios e calcula
- [ ] Implementar `GET /profitability/products?period=30d` — lista todos os produtos com margem calculada
- [ ] Implementar `GET /profitability/products/:itemId?period=30d` — detalhe por produto com breakdown por variação
- [ ] Implementar filtro por estado: `?status=loss`, `?status=warning`, etc.
- [ ] Retornar `missing_costs` com lista de variações sem custo cadastrado
- [ ] Testes unitários: cálculo com todos os campos, cálculo com custo parcial, produto sem vendas

---

## História 2 — Diagnóstico automático por produto

**Como** usuário
**Quero** entender o motivo do estado de cada produto
**Para** saber exatamente o que está errado e o que fazer

### Critérios de aceite
- Cada produto tem uma lista de diagnósticos com motivo em texto claro
- Cada diagnóstico tem uma recomendação acionável
- Diagnósticos são gerados automaticamente com base nos dados reais
- Não são gerados diagnósticos sem base em dados (sem inventar)

### Diagnósticos implementados

| Condição | Diagnóstico | Recomendação |
|---|---|---|
| gasto_ads > lucro_producao | "Gasto em ads maior que lucro de produção" | "Reduza o orçamento de ads ou aumente o preço" |
| roas_atual < roas_equilibrio | "ROAS abaixo do ponto de equilíbrio" | "Cada venda via ad está gerando prejuízo" |
| direct_order = 0 e expense > 0 nos últimos 30d | "Campanha gastando sem converter" | "Pause o anúncio deste produto" |
| margem_pct < 0 | "Produto vendido com prejuízo" | "Revise o preço ou reduza custos de produção" |
| margem_pct >= 40% e roas crescendo 7d vs 30d | "Produto saudável com tendência positiva" | "Candidato a aumentar investimento em ads" |
| qty_vendida = 0 nos últimos 30d e stock > 0 | "Produto sem vendas com estoque parado" | "Revise o preço ou pause a produção" |
| custo não cadastrado | "Custo de produção não cadastrado" | "Cadastre os custos para habilitar a análise" |

### Tasks
- [ ] Implementar `DiagnosisGeneratorService` — recebe dados calculados, retorna array de `{ diagnosis, recommendation, severity }`
- [ ] Integrar diagnóstico no retorno de `GET /profitability/products`
- [ ] Testes unitários: cada condição de diagnóstico individualmente

---

## História 3 — Painel de alertas e resumo geral

**Como** usuário
**Quero** ver um resumo geral da minha loja e os alertas mais urgentes
**Para** saber onde focar minha atenção primeiro

### Critérios de aceite
- Consigo ver um resumo da loja: total de produtos, quantos estão healthy/warning/loss/no_data
- Consigo ver os alertas mais urgentes ordenados por impacto (maior prejuízo primeiro)
- Consigo ver o lucro total da loja no período
- Consigo ver o gasto total em ads vs receita total

### Tasks
- [ ] Implementar `GET /profitability/summary?period=30d` — visão geral da loja
- [ ] Implementar `GET /profitability/alerts` — produtos que precisam de ação, ordenados por impacto
- [ ] Implementar `ProfitabilitySummaryService` — agrega resultados de todos os produtos
- [ ] Testes unitários: resumo com mix de estados, ordenação por impacto

---

## História 4 — Relatório exportável

**Como** usuário
**Quero** exportar um relatório completo de rentabilidade
**Para** analisar fora do sistema ou compartilhar

### Critérios de aceite
- Consigo exportar o relatório em JSON estruturado
- Relatório inclui: todos os produtos, métricas, diagnósticos e recomendações
- Relatório é adequado para ser colado em um prompt de IA para análise adicional

### Tasks
- [ ] Implementar `GET /profitability/report?period=30d&format=json` — relatório completo
- [ ] Estruturar JSON de forma que seja legível por humanos e por modelos de IA
- [ ] Testes unitários: estrutura do JSON, campos obrigatórios presentes

---

## Tabelas deste domínio
Nenhuma na v1 — calcula on-the-fly.

A tabela `profitability_snapshots` foi apagada (ADR-029).

> Detalhes em `00-database.md`
