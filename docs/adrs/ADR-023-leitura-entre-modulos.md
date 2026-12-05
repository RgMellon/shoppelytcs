# ADR-023 - Um módulo lê outro por consulta exportada

- **Status:** Aceito

## Contexto
Um módulo não acessa repositório ou entidade de outro, mas profitability precisa dos dados de três.

## Decisão
O módulo dono exporta de `application/` uma consulta que devolve dados simples
(`ReadCatalogUseCase`, `ReadSalesUseCase`, `ReadAdSpendUseCase`). Quem consome declara a porta em
`domain/` e põe o adaptador em `infra/`. A regra do dono (status que contam como venda, cobertura,
custo completo) fica na consulta dele. Rejeitado: ler as tabelas alheias com `PrismaService`.

## Consequências
Mudar o retorno de uma dessas consultas muda quem a consome.
