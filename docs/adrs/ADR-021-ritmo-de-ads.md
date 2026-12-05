# ADR-021 - Ads usa o ritmo comum com folga maior

- **Status:** Aceito

## Contexto
Ads tem limite próprio, de cerca de 5 chamadas por segundo, e divide o processo com catálogo e
pedidos (ADR-016).

## Decisão
O mesmo `Pacer`: 200 ms depois de uma chamada de ads, 120 ms depois das demais. Repetição após 1 s,
3 s e 9 s. Rejeitado: um `Pacer` só de ads.

## Consequências
Os jobs de pedidos e ads, ambos às 02:00, dividem a mesma fila de chamadas.
