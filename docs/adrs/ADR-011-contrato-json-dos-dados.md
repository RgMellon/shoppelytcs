# ADR-011 - Formato de IDs, dinheiro e página na API

- **Status:** Aceito

## Contexto
IDs da Shopee podem passar de 2^53, e os próximos domínios devolvem os mesmos tipos de dado.

## Decisão
IDs da Shopee como string; dinheiro como número em reais; percentual como fração (`0.14`); listas
paginadas como `{ items, page, pageSize, total }`. Rejeitado: IDs como número.

## Consequências
O cliente compara IDs como texto.
