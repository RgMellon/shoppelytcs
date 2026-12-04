# ADR-014 - O pedido não é apagado e os itens são um retrato

- **Status:** Aceito

## Contexto
A Shopee não dá uma chave estável por linha usada aqui, e o mesmo produto e variação pode repetir
dentro de um pedido. Há venda de produto que não está no catálogo.

## Decisão
O pedido é gravado por upsert e os itens são substituídos na mesma transação, só se o `update_time`
recebido não for anterior ao gravado. O item guarda `item_id`, `model_id` e nomes como a Shopee
mandou, sem chave estrangeira para o catálogo. Rejeitados: upsert item a item; chave estrangeira para
`product_variants`.

## Consequências
O `id` de um item muda a cada sync: nada deve apontar para ele. Quem cruza com o catálogo faz a
ligação pelos IDs da Shopee.
