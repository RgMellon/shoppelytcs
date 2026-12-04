# ADR-003 - Persistência com Prisma

- **Status:** Aceito

## Contexto
As stories citam TypeORM, mas o repositório já tem schema e migrations Prisma.

## Decisão
Usar Prisma, com repositórios em `infra/persistence/*.prisma.repository.ts`. Rejeitado: TypeORM,
que seria um segundo ORM sobre as mesmas tabelas.

## Consequências
Onde as stories dizem TypeORM, vale Prisma.
