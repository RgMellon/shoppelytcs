# ADR-002 - `auth` e `shopee.connection` são módulos separados

- **Status:** Aceito

## Contexto
Conta/sessão e conexão com a Shopee têm regras de negócio independentes.

## Decisão
`src/modules/auth` cuida de conta e sessão; `src/modules/shopee.connection` cuida de OAuth,
credencial e refresh. Outros domínios consomem apenas o guard e o gateway exportados pelo segundo.
Rejeitado: um único `AuthModule`, que exporia a credencial junto da conta.

## Consequências
O que os dois precisam (usuário autenticado, rota pública, erros) vive em `src/common`.
