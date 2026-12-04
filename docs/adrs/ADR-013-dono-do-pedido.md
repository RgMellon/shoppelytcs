# ADR-013 - O pedido pertence ao usuário e à loja

- **Status:** Aceito

## Contexto
`03-orders.md` pede `order_sn` único. O ADR-009 exige separar o dado sincronizado por usuário e loja.

## Decisão
`orders` e `order_sync_logs` gravam `shop_id`, e a unicidade é `(user_id, order_sn)`. Rejeitado:
`order_sn` único global, que faria a loja transferida colidir com os pedidos da conta anterior.

## Consequências
Leituras filtram pela loja conectada no momento.
