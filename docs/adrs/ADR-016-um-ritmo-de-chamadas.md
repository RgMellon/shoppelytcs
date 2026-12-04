# ADR-016 - Um ritmo de chamadas à Shopee por processo

- **Status:** Aceito

## Contexto
Catálogo e pedidos, cada um com o seu ritmo, passariam juntos de 10 chamadas por segundo.

## Decisão
Todo cliente de domínio injeta o mesmo `Pacer` (120 ms) de `PacerModule`, em `common/shopee`.
Rejeitado: um `Pacer` por módulo.

## Consequências
O ritmo é em memória: com mais de uma instância da API deixa de valer.
