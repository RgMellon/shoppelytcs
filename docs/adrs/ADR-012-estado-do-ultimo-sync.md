# ADR-012 - O estado do último sync é gravado

- **Status:** Aceito

## Contexto
Deduzir a data pelos produtos faria um sync interrompido parecer completo, e uma loja sem produtos
nunca teria data.

## Decisão
`catalog_sync_states` guarda uma linha por usuário e loja: o último disparo e `last_synced_at`, que só
avança quando o catálogo inteiro foi percorrido e o resultado não é `failed`. Um sync por usuário de
cada vez, com trava em memória.

## Consequências
Não há histórico. Com mais de uma instância da API a trava deixa de valer.
