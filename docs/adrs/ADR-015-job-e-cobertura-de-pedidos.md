# ADR-015 - O job busca por alteração e a cobertura vem dos logs

- **Status:** Aceito

## Contexto
Buscar por data de criação nunca atualizaria um pedido antigo cancelado depois. Em 2026-12-04, 55 de
107 pedidos alterados em uma semana tinham sido criados antes dela. Um resumo incompleto não pode
parecer completo.

## Decisão
- O job das 02:00 usa `time_range_field=update_time` sobre D-7 a D-1; o sync manual usa
  `create_time`.
- Cada disparo grava um log com `trigger`, janela, `listing_complete` e erros. A cobertura é calculada
  desses logs; quando termina antes de D-7, o job começa no fim dela, no máximo D-90.
- Pedido que falhou é pedido de novo no sync seguinte.
- Se a cobertura termina antes do fim de ontem, o sync manual roda antes o sync do job, com log
  `scheduled` próprio. Quem não deixa a API ligada às 02:00 recupera os dias perdidos ao sincronizar.

Rejeitados: job por `create_time`; erro em texto livre; tabela separada de estado; ampliar o sync
manual para 90 dias; recuperar na subida da API.

## Consequências
Os logs não podem ser apagados sem perder a cobertura.
