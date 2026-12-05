# ADR-015 - O job busca por alteração e a cobertura vem dos logs

- **Status:** Aceito

## Contexto
Buscar por data de criação nunca atualizaria um pedido antigo cancelado depois. Em 2026-12-04, 55 de
107 pedidos alterados em uma semana tinham sido criados antes dela. Um resumo incompleto não pode
parecer completo. O job só roda com a API no ar às 02:00, o que não é garantido, e o sync manual
busca por criação: sozinho, ele não vê mudança em pedido antigo.

## Decisão
- O job das 02:00 usa `time_range_field=update_time` sobre D-7 a D-1; o sync manual usa
  `create_time`.
- Cada disparo grava um log com `trigger`, janela, `listing_complete` e erros. A cobertura é calculada
  desses logs; quando termina antes de D-7, o job começa no fim dela, no máximo D-90.
- Pedido que falhou é pedido de novo no sync seguinte.
- Se a cobertura termina antes do fim de ontem, o sync manual roda antes o sync do job, com log
  `scheduled` próprio. Quem não deixa a API ligada às 02:00 recupera os dias perdidos ao sincronizar.

```mermaid
flowchart TD
    J["Job das 02:00"] --> S["Sync por alteração: de onde parou até o fim de ontem"]
    M["POST /orders/sync"] --> B{Cobertura termina antes do fim de ontem?}
    B -- sim --> S
    S -- "se veio do POST" --> C["Sync por criação: os days pedidos"]
    B -- "não, ou nunca sincronizou" --> C
```

Exemplo, com o último sync no dia 01 e o retorno no dia 11 pedindo 7 dias:

```mermaid
gantt
    title Retorno depois de 10 dias parado
    dateFormat YYYY-MM-DD
    axisFormat %d
    section Log scheduled
    Alterados do dia 01 ao dia 10 :2026-12-01, 2026-12-11
    section Log manual
    Criados do dia 04 ao dia 11 :2026-12-04, 2026-12-12
```

Rejeitados: job por `create_time`; erro em texto livre; tabela separada de estado; ampliar o sync
manual para 90 dias; recuperar na subida da API.

## Consequências
- Os logs não podem ser apagados sem perder a cobertura.
- Uma parada de até 90 dias não deixa buraco, desde que depois dela um sync manual ou um job liste
  tudo. Além de 90 dias, só os últimos 90 são recuperados.
- Ligar a API não dispara sync, e loja nunca sincronizada não tem o que recuperar.
- `days` não limita a recuperação.
- O sync manual faz mais chamadas e demora mais quando há dias faltando; o histórico mostra dois logs.
- A recuperação vai até o fim de ontem: mudança de hoje em pedido anterior aos `days` pedidos entra
  no próximo job.

Detalhes e limites em [orders-fluxo.md](../fluxos/orders-fluxo.md#fiquei-dias-sem-usar-perco-dados).
