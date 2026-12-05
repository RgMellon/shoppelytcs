# ADR-020 - Campanhas pedidas em lotes de 100

- **Status:** Aceito

## Contexto
A story e a POC diziam uma campanha por chamada. Em 2026-12-04 a API aceitou 66 e informou limite de
100, e um id recusado derruba o lote inteiro.

## Decisão
Lotes de 100; um lote recusado é dividido ao meio até isolar a campanha. Sem resposta ou por limite,
o lote inteiro falha, sem dividir. Token recusado mesmo depois de renovado encerra o sync: o problema é
da conexão, não de uma campanha. Rejeitado: uma campanha por chamada.

## Consequências
Um sync de 90 dias com 66 campanhas faz 3 chamadas de desempenho em vez de 198. Uma recusa que valha
para o lote todo gera até 199 chamadas por lote e janela.
