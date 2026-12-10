<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Como iniciar o projeto

### Pré-requisitos

- Node.js 23.3.0 (versão fixada no `.nvmrc`)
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

A API não sobe sem as variáveis do `.env.example`. Toda rota exige `Authorization: Bearer <token>`, menos `POST /auth/register` e `POST /auth/login`.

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

### Catálogo

Com a loja conectada:

| Rota | O que faz |
| --- | --- |
| `POST /catalog/sync` | Importa produtos e variações; responde o resumo quando termina (pode levar minutos) |
| `GET /catalog/sync/status` | Última sincronização completa, resultado do último disparo e totais |
| `GET /catalog/products?status=active\|inactive&page=&pageSize=` | Lista com preço mínimo e estoque total |
| `GET /catalog/products/:itemId` | Variações com preço e estoque |
| `GET /catalog/products/missing-costs` | Produtos com variação sem custo completo |
| `GET /catalog/products/:itemId/costs` | Custos de todas as variações |
| `GET` e `PUT /catalog/products/:itemId/variants/:modelId/cost` | Lê e grava o custo; o `PUT` substitui o custo inteiro. Produto sem variação usa `modelId` 0 |

Campos do custo: `filamentGrams` e `filamentPricePerKg` (enviados juntos), `energyCost`, `packagingCost`, `failureReserve` (reais) e `notes`. A resposta traz `filamentCost`, calculado. A taxa da Shopee não é cadastrada: o lucro a calcula pela [tabela de faixas](docs/profitability-fluxo.md#taxa-da-shopee).

### Perguntar sobre um produto

`POST /insights/products/{itemId}/questions` (produto na URL) e `POST /insights/questions` (produto pelo nome) respondem em texto sobre vendas, ads, lucro, sobra por venda e preços. Precisa de `GEMINI_API_KEY` no `.env` (opcional: sem ela só essa rota responde 503). Regras e diagramas em [docs/insights-fluxo.md](docs/insights-fluxo.md); contrato para o front em [docs/front-chat-contrato.md](docs/front-chat-contrato.md).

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

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ yarn install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
