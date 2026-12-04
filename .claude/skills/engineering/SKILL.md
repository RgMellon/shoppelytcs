---
name: engineering
description: Padrões de arquitetura do shopeelytics (NestJS, camadas, módulos, DTOs, injeção de dependência, erros, ADRs). Use somente ao criar módulo, arquivo ou camada, mover código, mudar limites entre módulos, tomar uma decisão técnica ou revisar arquitetura. Não use para lint, ajuste de testes existentes, correção de bug ou refactor local em arquivos que já estão no lugar certo.
---

# Engineering

Leia somente a referência que a tarefa exige.

| Tarefa | Referência |
| --- | --- |
| Criar módulo, decidir limites, saber o que vai em cada camada | [architecture.md](references/architecture.md) |
| Escrever DTO, controller, use case, injeção de dependência | [conventions.md](references/conventions.md) |
| Lançar ou mapear erros | [errors.md](references/errors.md) |
| Registrar decisão técnica | [adrs.md](references/adrs.md) |

## Pontos de sincronização

Se uma mudança exigir atualizar vários lugares juntos (ex.: um estado presente no type, no schema do banco e na máquina de estados), avise o usuário sobre **todos** os lugares antes de codar.
