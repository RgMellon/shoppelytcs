# ADR-010 - O catálogo não apaga, e todo produto tem ao menos uma variação

- **Status:** Aceito

## Contexto
O custo é cadastrado à mão por variação e não pode sumir porque algo saiu da Shopee.

## Decisão
- Produto que sai da Shopee vira `status = 'INACTIVE'`; variação que sai vira `is_active = false`.
- Produto sem variações ganha uma variação `model_id = 0`, com o preço e o estoque do produto.

Rejeitados: apagar linhas, que levaria o custo junto; custo ligado ao produto, que criaria dois
caminhos de custo.

## Consequências
Quem lê o catálogo filtra o que está ativo.
