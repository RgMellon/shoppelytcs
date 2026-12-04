# ADR-009 - Dado sincronizado pertence ao usuário e à loja

- **Status:** Aceito

## Contexto
O ADR-004 obriga os domínios seguintes a separar os dados por loja: uma loja pode mudar de conta.

## Decisão
- Tabelas sincronizadas gravam `user_id` e `shop_id`; a unicidade do ID da Shopee é por usuário
  (`(user_id, item_id)`). Leituras filtram pela loja conectada no momento.
- Um sync usa `ShopeeShopGateway.session`, presa à loja em que começou: se a conta mudar de loja, a
  chamada falha com `shopee_shop_changed`.
- A loja conectada vem de `ConnectedShopQuery`, exportada pelo módulo da conexão.

Rejeitado: ID da Shopee único global, que faria a loja transferida colidir com as linhas da conta
anterior.

## Consequências
Sem loja conectada, as leituras vêm vazias. Os dados antigos ficam gravados e voltam se a mesma loja
voltar à mesma conta.
