# Domínio: Catalog

## Contexto
Produtos e variações sincronizados da Shopee, com cadastro de custos de produção por variação.
É a base para todos os cálculos de margem — sem custo cadastrado, não há análise de rentabilidade.

---

## História 1 — Sincronização de produtos da Shopee

**Como** usuário autenticado com loja conectada
**Quero** sincronizar meus produtos da Shopee
**Para** ter a lista atualizada de produtos e variações no sistema

### Critérios de aceite
- Ao sincronizar, todos os produtos ativos da loja são importados
- Cada produto traz suas variações com preço e estoque atual
- Produtos já existentes são atualizados (não duplicados)
- Sei quando foi a última sincronização
- Produtos removidos da Shopee são marcados como inativos (não deletados)

### Tasks
- [ ] Criar entidade `Product` com TypeORM
- [ ] Criar entidade `ProductVariant` com TypeORM
- [ ] Criar migrations `create_products_table` e `create_product_variants_table`
- [ ] Implementar `ShopeeProductApiService` — encapsula chamadas para `get_item_list`, `get_item_base_info`, `get_model_list` com paginação automática
- [ ] Implementar `ProductSyncService` — orquestra sync, faz upsert de produtos e variações
- [ ] Implementar `POST /catalog/sync` — dispara sincronização, retorna resumo
- [ ] Implementar `GET /catalog/sync/status` — última sync, total de produtos, total de variações
- [ ] Testes unitários: upsert de produto novo, atualização de produto existente, produto sem variações

---

## História 2 — Listagem de produtos

**Como** usuário
**Quero** ver meus produtos com suas variações e estoques
**Para** ter visão do catálogo atual

### Critérios de aceite
- Consigo listar todos os produtos com nome, status, preço mínimo e estoque total
- Consigo ver as variações de um produto específico com preço e estoque individual
- Consigo filtrar por status (ativo, inativo)
- Consigo ver quais produtos ainda não têm custo cadastrado

### Tasks
- [ ] Implementar `GET /catalog/products` — lista com paginação, filtro por status
- [ ] Implementar `GET /catalog/products/:itemId` — detalhe com variações
- [ ] Implementar `GET /catalog/products/missing-costs` — produtos sem `ProductCost`
- [ ] Testes unitários: listagem, filtro, produto não encontrado

---

## História 3 — Cadastro de custos de produção

**Como** usuário
**Quero** cadastrar o custo de produção de cada variação dos meus produtos
**Para** que o sistema consiga calcular minha margem real

### Critérios de aceite
- Consigo cadastrar custo por variação individualmente
- Campos: filamento, energia, embalagem, reserva de falha, taxa Shopee %, observações
- Se o produto não tem variações, cadastro no modelo padrão
- Consigo atualizar um custo já cadastrado
- Consigo ver quais variações têm custo completo e quais estão incompletas
- Custo incompleto = qualquer campo obrigatório ausente (filamento, energia, embalagem, taxa Shopee)

### Tasks
- [ ] Criar entidade `ProductCost` com TypeORM
- [ ] Criar migration `create_product_costs_table`
- [ ] Implementar `PUT /catalog/products/:itemId/variants/:modelId/cost` — cria ou atualiza custo
- [ ] Implementar `GET /catalog/products/:itemId/variants/:modelId/cost` — retorna custo atual
- [ ] Implementar `GET /catalog/products/:itemId/costs` — retorna custos de todas as variações do produto
- [ ] Validar campos obrigatórios com `class-validator`
- [ ] Retornar flag `is_complete` indicando se todos os campos obrigatórios estão preenchidos
- [ ] Testes unitários: criação, atualização, validação de campos obrigatórios

---

## Tabelas deste domínio
- `products`
- `product_variants`
- `product_costs`

> Detalhes das colunas em `00-database.md`
