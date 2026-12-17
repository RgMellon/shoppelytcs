# shopeelytics

API que lê os dados de uma loja da Shopee (catálogo, pedidos e ads) e mostra o lucro real por produto.
NestJS 11, TypeScript, Node 22 e PostgreSQL com Prisma.

| Área | O que faz | Como funciona |
| --- | --- | --- |
| Conta e loja | cadastro, login e conexão com a Shopee | [auth-fluxo.md](docs/fluxos/auth-fluxo.md) |
| Catálogo | produtos, variações, estoque e custo por variação | [catalog-fluxo.md](docs/fluxos/catalog-fluxo.md) |
| Pedidos | vendas, com job diário | [orders-fluxo.md](docs/fluxos/orders-fluxo.md) |
| Ads | campanhas, desempenho, saldo e alertas | [ads-fluxo.md](docs/fluxos/ads-fluxo.md) |
| Lucro | taxa, custo e ads por produto, com diagnósticos | [profitability-fluxo.md](docs/fluxos/profitability-fluxo.md) |
| Ofertas relâmpago | repete a oferta para o dia seguinte | [flash-sale-fluxo.md](docs/fluxos/flash-sale-fluxo.md) |
| Perguntas sobre um produto | chat sobre vendas, ads, lucro e preços | [insights-fluxo.md](docs/insights-fluxo.md) |
| Diagnóstico do anúncio | sinais do anúncio e sugestões da IA | [diagnostico-do-anuncio.md](docs/diagnostico-do-anuncio.md) |

Rotas, tipos e erros: [contrato da API](docs/fluxos/api-contrato.md). Decisões técnicas:
[docs/adrs/](docs/adrs/).

## Como iniciar o projeto

### Pré-requisitos

- Node.js 22 (versão fixada no `.nvmrc`)
- Yarn
- Docker com Docker Compose

### Passo a passo

```bash
# 1. usar a versão correta do Node
nvm use

# 2. instalar as dependências
yarn install

# 3. criar o arquivo de variáveis de ambiente e preencher os segredos e as chaves da Shopee
cp .env.example .env

# 4. subir o PostgreSQL e esperar ficar saudável
docker compose -f docker-compose.dev.yml up -d --wait

# 5. aplicar as migrations e gerar o Prisma Client
yarn prisma:migrate
yarn prisma:generate

# 6. subir a API em modo de desenvolvimento
yarn start:dev
```

A API não sobe sem os segredos e as variáveis da Shopee do `.env.example`; `CORS_ORIGINS`, `TRUST_PROXY`, `GEMINI_API_KEY` e `GEMINI_MODEL` são opcionais. Toda rota exige `Authorization: Bearer <token>`, menos `POST /auth/register` e `POST /auth/login`.

A API responde em `http://localhost:3000`. Para usar outra porta, defina `PORT` no terminal: `PORT=3001 yarn start:dev`.

### Integração com o front

`CORS_ORIGINS` lista, separados por vírgula, os endereços do front liberados no navegador (local: `http://localhost:8080`). Vazio desliga o CORS.

- [Guia de integração, módulo a módulo](docs/fluxos/README.md)
- [Autenticação e conexão com a loja](docs/fluxos/auth-fluxo.md)
- [Contrato da API](docs/fluxos/api-contrato.md)

### Conectar a loja Shopee

Com o front, o fluxo está em [auth-fluxo.md](docs/fluxos/auth-fluxo.md). Sem ele, a conexão é concluída à mão:

1. `POST /auth/register` e `POST /auth/login` para obter o `accessToken`.
2. `GET /auth/shopee` devolve a `url` de autorização, válida por 5 minutos.
3. Autorize a loja no navegador. A Shopee volta para `SHOPEE_REDIRECT_URL` com `code`, `shop_id` e `state`.
4. Em até 10 minutos, chame `GET /auth/shopee/callback?code=...&shop_id=...&state=...` com o `accessToken`.

Depois disso, `GET /auth/shopee/status` mostra a conexão e o token é renovado sozinho. `POST /auth/shopee/refresh` força a renovação.

### Primeiros dados

Com a loja conectada, nesta ordem: `POST /catalog/sync`, o custo de cada variação
(`PUT /catalog/products/:itemId/variants/:modelId/cost`, com `unitCost`, `packagingCost` e `notes`),
`POST /orders/sync` com `{"days": 90}` e `POST /marketing/sync` com `{"days": 91}`.

### IA

As perguntas sobre um produto e as sugestões do diagnóstico usam o Gemini e precisam de
`GEMINI_API_KEY`; sem ela, essas rotas respondem 503 e o resto funciona.

### Banco de dados

O PostgreSQL local usa a porta `5435` no host. Usuário, senha e banco são `shopeelytics`.

| Comando | O que faz |
| --- | --- |
| `yarn prisma:migrate` | Cria e aplica migrations após mudanças no `prisma/schema.prisma` |
| `yarn prisma:generate` | Regenera o Prisma Client |
| `yarn prisma:studio` | Abre o Prisma Studio para navegar pelos dados |
| `docker compose -f docker-compose.dev.yml down` | Para o banco e mantém os dados |
| `docker compose -f docker-compose.dev.yml down -v` | Para o banco e **apaga os dados** |

## Outros comandos

| Comando | O que faz |
| --- | --- |
| `yarn build` | Compila o projeto |
| `yarn start:prod` | Roda a versão compilada |
| `yarn lint` | Roda o ESLint e corrige o que for possível |
| `yarn test` | Testes unitários |
| `yarn test:e2e` | Testes end-to-end (exigem o banco no ar; usam o banco `shopeelytics_test` e uma Shopee falsa na porta 4599) |
| `yarn test:cov` | Cobertura de testes |

## Deploy

O merge na `main` publica em produção e roda `prisma migrate deploy`
([ADR-029](docs/adrs/ADR-029-custo-unitario.md)).
