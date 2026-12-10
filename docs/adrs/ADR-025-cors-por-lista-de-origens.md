# ADR-025 - CORS por lista de origens

- **Status:** Aceito

## Contexto
O front roda em outro endereço (local: `http://localhost:8080`) e chama a API pelo navegador.

## Decisão
`CORS_ORIGINS` lista as origens liberadas, separadas por vírgula. Sem a variável, o CORS fica
desligado. Uma entrada que não seja uma origem `http` ou `https` impede a API de subir. Sem cookies:
a sessão vai no cabeçalho `Authorization`. `Retry-After` é exposto para o front tratar o `429`.
Rejeitado: liberar qualquer origem (`*`) e fixar o endereço no código.

## Consequências
Cada novo endereço do front precisa entrar na variável, seguido de reinício da API.
