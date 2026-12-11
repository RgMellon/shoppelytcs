# shopeelytics

API em NestJS 11, TypeScript strict, Node 22 (`.nvmrc`), yarn.

## Comandos

- `yarn start:dev` — sobe a API
- `yarn build` · `yarn lint` · `yarn test` · `yarn test:e2e`
- Criou ou recebeu migration? Aplique também no banco local (`yarn prisma migrate deploy`), conferindo antes que o `DATABASE_URL` aponta para o Docker local, nunca para produção
- O e2e não roda na pipeline: é o seu feedback. Rode-o localmente (com `caffeinate -i`) antes de entregar mudança que toque rota, banco ou integração

## Arquitetura (invariantes)

- Módulos por intenção de negócio em `src/modules/[domain]/`, com `domain/`, `application/`, `infra/` e `interface/`
- `domain/` não depende de framework, banco ou HTTP
- Use cases não importam `@nestjs/common`
- Um módulo não acessa repositório ou entidade de outro

**Use a skill `engineering` somente quando a tarefa envolver estrutura ou arquitetura:** criar módulo, arquivo ou camada, mover código, mudar limites entre módulos ou tomar uma decisão técnica.

Não use para mudanças dentro de arquivos que já estão no lugar certo, como corrigir lint, ajustar testes existentes, corrigir um bug ou fazer um refactor local.
