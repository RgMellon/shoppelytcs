# ADR-025 - A conversa é um módulo próprio

- **Status:** Aceito

## Contexto
A conversa sobre um produto vai crescer para a loja inteira e ganhar histórico. Isso não é um cálculo
de lucro.

## Decisão
`modules/insights`, com a rota `POST /insights/products/:itemId/questions`. As contas ficam em
`profitability`, que exporta `ReadProductFiguresUseCase` (ADR-023). `insights` formata, confere e
conversa. A conversa não é gravada: o front guarda e reenvia o `history`. Rejeitado: rota dentro de
`profitability`.

## Consequências
Mudar o retorno de `ReadProductFiguresUseCase` muda `insights`. O ads rateado por variação existe só
aqui; as telas de lucro não o usam.
