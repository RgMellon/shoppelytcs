# ADR-018 - Um fato por campanha e dia, só com contagens e dinheiro

- **Status:** Aceito

## Contexto
A Shopee guarda cerca de 6 meses e atribui pedidos até 7 dias depois do clique. Razões prontas vêm
arredondadas e não se somam.

## Decisão
`unique(ad_campaign_id, date)` com upsert que substitui o dia; nada é apagado. Um dia só é gravado se
a janela veio inteira. CTR, ROAS, ACOS, conversão e custos são calculados das somas na leitura.
Produtos são `item_ids`, sem chave estrangeira para o catálogo. Rejeitados: apagar e reinserir o
período; gravar as razões da Shopee.

## Consequências
Quem consultar o banco direto precisa calcular as razões. Fórmulas em
[ads-fluxo.md](../fluxos/ads-fluxo.md#métricas).
