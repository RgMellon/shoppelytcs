# ADR-006 - Callback da Shopee autenticado, com `state` assinado

- **Status:** Aceito

## Contexto
O retorno da Shopee não identifica o usuário do sistema.

## Decisão
`SHOPEE_REDIRECT_URL` aponta para o cliente, que recebe `code`, `shop_id` e `state` e chama
`GET /auth/shopee/callback` com o JWT. O `state` é um token de 10 minutos preso ao usuário, assinado
com `SHOPEE_STATE_SECRET`. Como a Shopee aceita qualquer `shop_id` na troca do `code`, ele só vale se
estiver no `shop_id_list` da resposta. Rejeitado: callback público identificado só pelo `state`.

## Consequências
Sem frontend, a conexão é concluída à mão. O risco restante está no [ADR-001](ADR-001-risco-redirect-shopee.md).
