# ADR-022 - Profitability é um módulo próprio, sem tabela

- **Status:** Aceito

## Contexto
A rentabilidade cruza catálogo, pedidos e ads, e nenhum deles é dono do resultado.

## Decisão
`src/modules/profitability` calcula tudo a cada requisição e não grava nada;
`profitability_snapshots` ficou sem uso e foi apagada depois
([ADR-029](ADR-029-custo-unitario.md)). Rejeitado: calcular dentro de `catalog`, que passaria a
conhecer três domínios.

## Consequências
Todo número reflete o custo e a taxa de hoje. Se o volume pesar, o cache é uma decisão nova.
