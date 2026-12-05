# ADR-024 - Contrato JSON de profitability

- **Status:** Aceito

## Contexto
O relatório é consumido por pessoas, por um frontend e por modelos de IA.

## Decisão
Segue o ADR-011. Estados `healthy`, `warning`, `loss`, `no_data` e `no_sales`; diagnósticos
`{ code, diagnosis, recommendation, severity }`; nomes em camelCase; o que não pode ser calculado é
`null`. Rejeitado: devolver 0 no que não se calcula, que confundiria "sem custo" com "sem lucro".

## Consequências
Renomear um campo, estado ou `code` quebra quem consome.
