# Arquitetura

## Estrutura de módulos

Cada feature é organizada por intenção de negócio (Bounded Context), nunca por camada técnica.

```
src/modules/[domain]/
├── domain/
│   ├── [domain].entity.ts          ← entidades e value objects
│   └── [domain].repository.ts      ← interface (port)
├── application/
│   └── use-cases/
│       └── [action].use-case.ts
├── infra/
│   └── persistence/
│       └── [domain].[db].repository.ts   ← implementação concreta
├── interface/
│   ├── dto/
│   │   └── [action].dto.ts
│   └── [domain].controller.ts
└── [domain].module.ts
```

Nomes compostos de módulo usam dot notation (`content.generation`, `user.profile`), nunca hífen ou underscore.

## Camadas

| Camada | Responsabilidade |
| --- | --- |
| `domain` | Entidades, value objects, regras puras, interfaces de repositório |
| `application` | Use cases e orquestração |
| `infra` | Implementações concretas (banco, APIs externas, filas) |
| `interface` | Entrada de dados (HTTP, CLI, eventos) e DTOs |

## Domínio

É o problema de negócio que o módulo resolve. Vivem em `domain/`: entidades, regras puras, tipos da linguagem do negócio e interfaces de repositório e actions.

Nunca entra em `domain/`: banco/ORM, decorators do NestJS, HTTP, filas, APIs externas. Se o banco ou o framework mudar, `domain/` não muda.

## Regras

- Regras de negócio vivem em `domain/`, nunca em controllers ou infra
- Nenhum módulo acessa diretamente repositório ou entidade de outro
- Controllers recebem o DTO e passam direto ao use case; o mapeamento DTO → entidade é do use case
- Controllers não importam tipos de `domain/`

## Quando não separar em módulos

Só crie um módulo se o fluxo de negócio for genuinamente independente. Se uma mudança de regra exige alterar mais de um módulo, os limites estão errados.
