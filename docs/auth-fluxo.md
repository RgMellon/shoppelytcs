# Autenticação e conexão com a loja

Como o front entra no sistema e liga a conta a uma loja da Shopee. O formato de cada rota está em
[api-contrato.md](api-contrato.md).

## Índice

1. [Dois tokens diferentes](#dois-tokens-diferentes)
2. [Primeiro acesso](#primeiro-acesso)
3. [Cadastro e login](#cadastro-e-login)
4. [Usar e perder a sessão](#usar-e-perder-a-sessão)
5. [Conectar a loja](#conectar-a-loja)
6. [Página de retorno no front](#página-de-retorno-no-front)
7. [Estado da conexão](#estado-da-conexão)
8. [Renovação do token da Shopee](#renovação-do-token-da-shopee)
9. [Quando precisa reconectar](#quando-precisa-reconectar)
10. [Uma loja por conta](#uma-loja-por-conta)
11. [O que não existe](#o-que-não-existe)
12. [Configuração do ambiente](#configuração-do-ambiente)
13. [Onde está cada regra no código](#onde-está-cada-regra-no-código)

## Dois tokens diferentes

```mermaid
flowchart LR
    F["Front"] -- "accessToken (sessão)" --> A["API shopeelytics"]
    A -- "token da loja (Shopee)" --> S["API Shopee"]
```

|             | Sessão do usuário         | Token da loja                            |
| ----------- | ------------------------- | ---------------------------------------- |
| Quem guarda | o front                   | só a API, cifrado no banco               |
| Como nasce  | `POST /auth/login`        | autorização da loja na Shopee            |
| Validade    | 24 horas                  | informada pela Shopee (cerca de 4 horas) |
| Renovação   | não há: faz login de novo | automática pela API                      |

O front **nunca** vê o token da Shopee.

## Primeiro acesso

```mermaid
flowchart TD
    R["POST /auth/register"] --> L["POST /auth/login"]
    L --> T["guarda o accessToken"]
    T --> E["GET /auth/shopee/status"]
    E --> C{"connected?"}
    C -- "não" --> P["conectar a loja"]
    C -- "sim" --> N{"needsReconnect?"}
    N -- "sim" --> P
    N -- "não" --> D["telas do sistema"]
    P --> E
```

## Cadastro e login

```mermaid
sequenceDiagram
    participant F as Front
    participant A as API
    F->>A: POST /auth/register {email, password}
    A-->>F: 201 {id, email, createdAt}
    F->>A: POST /auth/login {email, password}
    A-->>F: 200 {accessToken, expiresIn: 86400}
```

O cadastro **não** faz login: chame o login em seguida.

| Regra                             | Valor                                                                               |
| --------------------------------- | ----------------------------------------------------------------------------------- |
| Email                             | válido, até 255 caracteres; espaços nas pontas e maiúsculas são ignorados           |
| Senha                             | mínimo de 8 caracteres e máximo de 72 bytes (acento e emoji ocupam mais de um byte) |
| Email desconhecido e senha errada | mesma resposta, `401 invalid_credentials`                                           |
| Limite                            | 10 chamadas por minuto por IP em cada uma das duas rotas                            |

## Usar e perder a sessão

Toda rota, menos cadastro e login, exige o cabeçalho:

```
Authorization: Bearer <accessToken>
```

```mermaid
flowchart TD
    Q["requisição com Bearer"] --> V{"token válido, dentro das 24h<br/>e usuário ainda existe?"}
    V -- "sim" --> OK["a rota responde"]
    V -- "não" --> U["401, sem code"]
    U --> L["front apaga o token e vai para o login"]
```

- Não há refresh token da sessão. Depois de `expiresIn` segundos, o usuário faz login de novo.
- `POST /auth/logout` responde 204 e **não invalida** o token: sair é o front apagá-lo.
- A sessão usa cabeçalho, não cookie: não é preciso `credentials: 'include'`.
- `401 invalid_credentials` (login errado) é diferente do `401` sem `code` (sessão inválida).

## Conectar a loja

A Shopee devolve o usuário para uma página **do front**, e o front entrega o retorno à API
([ADR-006](adrs/ADR-006-callback-autenticado.md)).

```mermaid
sequenceDiagram
    participant U as Usuário
participant F as Front
    participant A as API
    participant S as Shopee
    U->>F: clica em "Conectar loja"
    F->>A: 1. GET /auth/shopee
    A-->>F: {url}
    F->>S: 2. window.location = url
    U->>S: 3. faz login e autoriza
    S-->>F: 4. redireciona para SHOPEE_REDIRECT_URL?state&code&shop_id
    F->>A: 5. GET /auth/shopee/callback?code&shop_id&state (com Bearer)
    A->>S: 6. troca o code pelos tokens
    S-->>A: tokens e lojas autorizadas
    A-->>F: 200 {connected: true, shopId, expiresAt}
```

| Prazo                                  | Valor                                                        |
| -------------------------------------- | ------------------------------------------------------------ |
| `url` devolvida por `GET /auth/shopee` | 5 minutos: abra logo, não guarde                             |
| `state`                                | 10 minutos entre o passo 1 e o 5, preso ao usuário que pediu |

### O que o passo 5 confere, em ordem

```mermaid
flowchart TD
    A{"veio main_account_id sem shop_id?"} -- "sim" --> E1["400 main_account_not_supported"]
    A -- "não" --> B{"code, state e shop_id positivo?"}
    B -- "não" --> E2["400 invalid_callback"]
    B -- "sim" --> C{"state é deste usuário e não venceu?"}
    C -- "não" --> E3["400 invalid_state"]
    C -- "sim" --> D{"a conta já tem outra loja?"}
    D -- "sim" --> E4["409 different_shop_not_supported"]
    D -- "não" --> F{"Shopee aceitou o code?"}
    F -- "não" --> E5["502 shopee_request_failed"]
    F -- "sim" --> G{"shop_id está entre as lojas autorizadas?"}
    G -- "não" --> E6["400 shop_id_mismatch"]
    G -- "sim" --> H["grava a conexão: 200"]
```

| `code`                                                                           | O que mostrar ao usuário                      |
| -------------------------------------------------------------------------------- | --------------------------------------------- |
| `main_account_not_supported`                                                     | autorize uma loja, não a conta principal      |
| `invalid_callback`, `invalid_state`, `shop_id_mismatch`, `shopee_request_failed` | a conexão falhou, comece de novo              |
| `different_shop_not_supported`                                                   | esta conta já pertence a outra loja           |
| `shop_already_connected` (409)                                                   | outra conta ligou esta loja no mesmo instante |

## Página de retorno no front

O front precisa de uma rota, por exemplo `/callback`, cujo endereço completo é o valor de
`SHOPEE_REDIRECT_URL` na API. Com o front em `http://localhost:8080`:
`SHOPEE_REDIRECT_URL=http://localhost:8080/callback`.

```mermaid
flowchart TD
    A["/callback?state&code&shop_id"] --> B{"há sessão válida?"}
    B -- "não" --> C["guarda os parâmetros, faz login<br/>e volta, dentro dos 10 minutos"]
    C --> D
    B -- "sim" --> D["GET /auth/shopee/callback com os mesmos parâmetros"]
    D --> E{"200?"}
    E -- "sim" --> F["limpa a URL e vai para o início"]
    E -- "não" --> G["mostra o erro e o botão de conectar de novo"]
```

- Repasse os parâmetros como vieram; `main_account_id` também, se vier.
- Chame o callback **uma vez só**: o `code` é de uso único. Cuidado com efeitos que rodam duas vezes
  em desenvolvimento (React `StrictMode`).
- A sessão precisa sobreviver à ida até a Shopee, que recarrega a página: guardar o token só em
  memória não serve.

## Estado da conexão

`GET /auth/shopee/status`, `POST /auth/shopee/refresh` e o callback devolvem o mesmo formato:

```json
{
  "connected": true,
  "needsReconnect": false,
  "shopId": "55",
  "expiresAt": "2026-12-05T21:02:58.120Z"
}
```

```mermaid
stateDiagram-v2
    [*] --> SemLoja : connected false
    SemLoja --> Conectada : callback com sucesso
    Conectada --> Conectada : renovação com sucesso
    Conectada --> Marcada : Shopee recusa a renovação
    Marcada --> Conectada : nova tentativa dá certo ou reconexão
    Conectada --> SemLoja : outra conta autoriza a mesma loja
    Marcada --> SemLoja : outra conta autoriza a mesma loja
```

| Estado    | `connected` | `needsReconnect` | O front faz                                           |
| --------- | ----------- | ---------------- | ----------------------------------------------------- |
| Sem loja  | `false`     | `false`          | oferece conectar                                      |
| Conectada | `true`      | `false`          | segue normal                                          |
| Marcada   | `true`      | `true`           | pede reconexão; o sync ainda funciona até `expiresAt` |

`expiresAt` é o vencimento do token da loja, não da sessão. Um `expiresAt` próximo é normal: a API
renova sozinha.

## Renovação do token da Shopee

O front não precisa fazer nada.

```mermaid
flowchart TD
    J["job a cada 5 minutos"] --> P{"faltam menos de 30 minutos?"}
    P -- "não" --> N["não renova"]
    P -- "sim" --> M{"loja marcada?"}
    M -- "não" --> R["renova"]
    M -- "sim" --> H{"última falha há 1h ou mais<br/>e token vencido há no máximo 30 dias?"}
    H -- "sim" --> R
    H -- "não" --> N
    C["chamada à Shopee recusada por token inválido"] --> R
    B["POST /auth/shopee/refresh"] --> R
    R --> O{"Shopee respondeu?"}
    O -- "com tokens" --> OK["grava o par novo e desmarca"]
    O -- "recusou" --> X["marca a loja"]
    O -- "não respondeu" --> Y["falha; só quem já estava marcado é remarcado"]
```

`POST /auth/shopee/refresh` é opcional, para um botão de "renovar agora". Limite: 5 por minuto por
conta.

| Resposta                    | Quando               |
| --------------------------- | -------------------- |
| `200` com o estado          | renovou              |
| `404 shopee_not_connected`  | a conta não tem loja |
| `502 shopee_refresh_failed` | a Shopee não renovou |
| `429`                       | passou do limite     |

## Quando precisa reconectar

Só as chamadas que falam com a Shopee dependem do token da loja.

```mermaid
flowchart TD
    A["POST /catalog/sync, /orders/sync, /ads/sync<br/>ou GET /ads/balance"] --> B{"há loja?"}
    B -- "não" --> E1["403 shopee_not_connected"]
    B -- "sim" --> C{"marcada com token vencido,<br/>ou tokens ilegíveis?"}
    C -- "sim" --> E2["403 shopee_reconnect_required"]
    C -- "não" --> OK["chama a Shopee"]
```

| Rotas                                            | Sem loja                                       | Precisando reconectar          |
| ------------------------------------------------ | ---------------------------------------------- | ------------------------------ |
| syncs e saldo de ads                             | `403`                                          | `403`                          |
| leituras (catálogo, pedidos, ads, profitability) | `200` vazio; um item específico responde `404` | `200` com o que já foi gravado |
| cadastro de custo                                | `404 product_not_found`                        | funciona                       |

Reconectar é o mesmo fluxo de [Conectar a loja](#conectar-a-loja), com a mesma loja.

## Uma loja por conta

```mermaid
flowchart LR
    A["conta A + loja 55"] -- "conta B autoriza a loja 55" --> B["conta B fica com a loja"]
    B --> C["conta A volta a connected false"]
```

- Uma conta não troca de loja: autorizar outra responde `409 different_shop_not_supported`.
- Quem prova a autorização na Shopee leva a loja ([ADR-004](adrs/ADR-004-uma-loja-por-conta.md)).
- Há um risco aceito sobre o endereço de retorno
  ([ADR-001](adrs/ADR-001-risco-redirect-shopee.md)), a revisar antes de abrir o sistema a terceiros.

## O que não existe

| Não há                                           | O que o front faz                |
| ------------------------------------------------ | -------------------------------- |
| rota com os dados do usuário logado (`/auth/me`) | guarda o email digitado no login |
| refresh token da sessão                          | pede login de novo após 24h      |
| recuperação ou troca de senha                    | não oferece                      |
| desconectar a loja                               | não oferece                      |

## Configuração do ambiente

| Variável da API       | Valor com o front local                              |
| --------------------- | ---------------------------------------------------- |
| `CORS_ORIGINS`        | `http://localhost:8080` (lista separada por vírgula) |
| `SHOPEE_REDIRECT_URL` | `http://localhost:8080/callback`                     |

```mermaid
flowchart TD
    A["navegador chama a API"] --> B{"origem está em CORS_ORIGINS?"}
    B -- "sim" --> C["o front lê a resposta, inclusive erros e Retry-After"]
    B -- "não" --> D["o navegador bloqueia a resposta"]
```

- A origem é esquema, host e porta: `http://127.0.0.1:8080` é diferente de `http://localhost:8080`.
- A barra no final é ignorada. Caminho ou `*` impedem a API de subir.
- Vazio ou ausente desliga o CORS ([ADR-025](adrs/ADR-025-cors-por-lista-de-origens.md)).
- Mudou o `.env`, reinicie a API.

## Onde está cada regra no código

| Regra                                   | Arquivo                                                                                                                             |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Rotas fechadas por padrão               | [jwt-auth.guard.ts](../src/modules/auth/infra/security/jwt-auth.guard.ts)                                                           |
| Sessão de 24h                           | [jwt.token-issuer.ts](../src/modules/auth/infra/security/jwt.token-issuer.ts)                                                       |
| Email e senha                           | [user.entity.ts](../src/modules/auth/domain/user.entity.ts)                                                                         |
| `state` de 10 minutos                   | [jwt.connection-state.ts](../src/modules/shopee.connection/infra/shopee/jwt.connection-state.ts)                                    |
| Conferências do callback                | [connect-shop.use-case.ts](../src/modules/shopee.connection/application/use-cases/connect-shop.use-case.ts)                         |
| Estado, reconexão e janela de renovação | [shopee-credential.entity.ts](../src/modules/shopee.connection/domain/shopee-credential.entity.ts)                                  |
| Renovação                               | [refresh-credential.use-case.ts](../src/modules/shopee.connection/application/use-cases/refresh-credential.use-case.ts)             |
| Uma loja por conta                      | [shopee-credential.prisma.repository.ts](../src/modules/shopee.connection/infra/persistence/shopee-credential.prisma.repository.ts) |
| CORS                                    | [cors.ts](../src/common/config/cors.ts) e [app.setup.ts](../src/app.setup.ts)                                                       |
