# ADR-004 - Uma loja por conta e uma conta por loja

- **Status:** Aceito

## Contexto
As tabelas de dados guardam `user_id` sem `shop_id`, e duas contas na mesma loja disputariam a
rotação do token.

## Decisão
`user_id` e `shop_id` são únicos em `shopee_credentials`. A conta que prova a autorização na Shopee
leva a loja. A mesma conta não troca de loja. Rejeitado: várias lojas por conta.

## Consequências
Catálogo, pedidos e ads **precisam** gravar `shop_id` nos dados, ou apagá-los quando a loja sai da
conta: uma conta que perdeu a loja pode conectar outra.
