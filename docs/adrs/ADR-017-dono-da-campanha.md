# ADR-017 - A campanha de ads é do usuário e da loja

- **Status:** Aceito

## Contexto
A story pede `campaign_id` único no banco. Uma loja transferida para outra conta colidiria com as
linhas da conta anterior.

## Decisão
`shop_id` em campanha e log, e `unique(user_id, campaign_id)`, como em ADR-009. Rejeitado:
`campaign_id` único global.

## Consequências
Toda leitura filtra por usuário e loja conectada. A métrica referencia o id interno da campanha.
