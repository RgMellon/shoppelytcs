# ADR-008 - Rotas fechadas por padrão, erros com `code` e acesso à Shopee pelo gateway

- **Status:** Aceito

## Contexto
Os próximos domínios precisam seguir o mesmo contrato de autenticação, erro e chamada à Shopee.

## Decisão
- Um guard global exige JWT em toda rota; a exceção é marcada com `@Public()`.
- Erros de negócio estendem `DomainError` com um `code` estável, mapeado para status em
  `DomainExceptionFilter`: `{ "statusCode", "code", "message" }`.
- Rotas de sync usam `ShopeeAuthGuard` e chamam a Shopee por `ShopeeShopGateway`, ambos exportados
  por `ShopeeConnectionModule`.

## Consequências
Um erro novo sem entrada no filtro responde 500.
