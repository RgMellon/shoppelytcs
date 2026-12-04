# ADR-007 - Um refresh por vez por credencial, com trava no Postgres

- **Status:** Aceito

## Contexto
Cada refresh devolve um par novo; a documentação da Shopee trata o refresh token como de uso único.
Perder ou sobrescrever um par obriga o lojista a reconectar.

## Decisão
Transação Prisma interativa com `SELECT ... FOR UPDATE`, `timeout` de 30 s e `maxWait` de 15 s (o
padrão de 5 s é menor que a chamada), releitura, uma chamada à Shopee com timeout de 10 s e gravação.
No encerramento, o refresh em andamento é gravado antes de o Prisma desconectar. Rejeitado: trava em
memória, que não vale entre instâncias.

## Consequências
Cada refresh em andamento ocupa uma conexão do pool. A espera pela trava gasta o mesmo timeout da
transação: quem esperou mais de 15 s desiste sem chamar a Shopee, para que um par novo sempre tenha
tempo de ser gravado. Se o processo morrer sem aviso entre a resposta
e a gravação, o par se perde.
