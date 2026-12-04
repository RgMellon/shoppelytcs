# ADR-005 - Tokens da Shopee cifrados no banco

- **Status:** Aceito

## Contexto
Um dump do banco com tokens em texto puro dá acesso às lojas.

## Decisão
AES-256-GCM, formato `v1:<iv>:<tag>:<cifra>` em base64, chave de 32 bytes em
`SHOPEE_TOKEN_ENCRYPTION_KEY`.

## Consequências
Perder ou trocar a chave obriga todas as lojas a reconectar. Um token que não decifra aparece como
`needsReconnect`, barra o sync e não é enviado à Shopee; a linha fica intacta (recolocar a chave certa
recupera) até um novo callback substituí-la.
