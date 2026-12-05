# ADR-019 - Cobertura por dia, separada das falhas por campanha

- **Status:** Aceito

## Contexto
Uma campanha que sempre falha não pode impedir a cobertura nem calar o alerta de saldo, e um período
incompleto não pode parecer completo.

## Decisão
Um dia está coberto quando um log com `listing_complete` o leu depois de ele acabar em São Paulo.
Falhas de desempenho ficam em `errors` e pendentes até um sync posterior, que pediu a campanha
(`campaign_ids`), reler os dias. O job lê D-8 a D-1; job e sync manual recuam até o primeiro dia não
coberto, no máximo 179 dias. Campanha fora da listagem (`unlisted_at`) ainda é pedida por 8 dias.
Rejeitado: exigir um sync sem falha para cobrir o dia.

## Consequências
Os logs não podem ser apagados sem perder a cobertura. Falha antiga de uma campanha só se resolve com
sync manual que inclua o dia.
