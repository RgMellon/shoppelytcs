# shopeelytics

API em NestJS 11, TypeScript strict, Node 23.3.0 (`.nvmrc`), yarn.

## Comandos

- `yarn start:dev` — sobe a API
- `yarn build` · `yarn lint` · `yarn test` · `yarn test:e2e`

## Arquitetura (invariantes)

- Módulos por intenção de negócio em `src/modules/[domain]/`, com `domain/`, `application/`, `infra/` e `interface/`
- `domain/` não depende de framework, banco ou HTTP
- Use cases não importam `@nestjs/common`
- Um módulo não acessa repositório ou entidade de outro

**Antes de criar ou alterar código em `src/`, use a skill `engineering`.**
