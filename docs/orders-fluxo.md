# Fluxo e regras de Orders

Como o módulo `orders` funciona. Os pontos marcados com `*` dependem de um comportamento da Shopee
que não foi observado na loja.

## Caminho de uma requisição

```mermaid
sequenceDiagram
    participant C as Cliente ou relógio
    participant O as modules/orders
    participant S as modules/shopee.connection
    participant X as API Shopee
    participant P as PrismaService
    C->>O: 1. POST /orders/sync ou job das 02:00
    O->>S: 2. sessão da loja
    S->>X: 2. get_order_list e get_order_detail
    O->>P: 3. pedidos, itens e log
    O-->>C: log do sync
    C->>O: 4. lista, detalhe, resumo e logs
    O->>P: 4. leitura do usuário e da loja conectada
```

## Sync manual e job diário

| | Manual | Job |
| --- | --- | --- |
| Disparo | `POST /orders/sync` | 02:00 de `America/Sao_Paulo` |
| Período | últimos `days` (1 a 90, padrão 30) até agora | D-7 a D-1; recua se houver buraco |
| Busca por | data de criação | data de alteração |
| Serve para | trazer histórico | pegar venda nova e mudança em pedido antigo |

Antes do sync manual, se faltar algum dia, o sistema faz o que o job deixou de fazer:

```mermaid
flowchart TD
    A["POST /orders/sync"] --> B{Cobertura termina antes do fim de ontem?}
    B -- sim --> C["Roda o sync do job (log scheduled)"]
    C --> D["Roda o sync manual pedido (log manual)"]
    B -- "não, ou nunca sincronizou" --> D
```

Cada um dos dois syncs segue este caminho:

```mermaid
flowchart TD
    A[Início: grava o log] --> B[Divide o período em janelas de até 15 dias]
    B --> C[Lista os pedidos de cada janela]
    C --> D[Junta os pedidos que falharam antes]
    D --> E[Pede detalhes em grupos de 50]
    E --> F{Pedido completo?}
    F -- não --> G[Anota o erro e segue]
    F -- sim --> H{Mais velho que o gravado?}
    H -- sim --> I[Mantém o gravado]
    H -- não --> J[Grava o pedido e troca os itens]
    G --> K[Fecha o log: success, partial ou failed]
    I --> K
    J --> K
```

- Entre duas chamadas à Shopee há pelo menos 120 ms, somando catálogo e pedidos.
- Uma chamada que falha é repetida duas vezes (1 s e 3 s). Cinco falhas seguidas encerram o sync.
- Nenhum pedido é apagado. Nada sobre o comprador é pedido ou guardado.
- Se a loja da conta mudar ou a conexão cair, o sync para e mantém o que já gravou.

## De onde o job começa

Vale para o job das 02:00 e para a recuperação feita antes do sync manual.

A **cobertura** é o período em que os dados estão em dia. Só um sync que chegou ao fim com todas as
janelas listadas a aumenta.

```mermaid
flowchart TD
    A[Job das 02:00] --> B{Cobertura termina antes de D-7?}
    B -- não --> C[Busca D-7 a D-1]
    B -- sim --> D{Termina antes de D-90?}
    D -- não --> E[Busca do fim da cobertura até D-1]
    D -- sim --> F[Busca D-90 a D-1 e recomeça a cobertura]
```

Loja recém-conectada não busca histórico sozinha: é preciso um sync manual.

## O que conta como venda

```mermaid
flowchart LR
    P[Pedido] --> S{Status atual}
    S -- "READY_TO_SHIP, PROCESSED, SHIPPED, TO_CONFIRM_RECEIVE, COMPLETED" --> V[Conta]
    S -- "UNPAID, INVOICE_PENDING, RETRY_SHIP, IN_CANCEL, CANCELLED, TO_RETURN, status desconhecido" --> N[Não conta]
    V --> Q{Item de combo com preço 0?*}
    Q -- não --> R["Unidades e receita (quantidade × preço com desconto)"]
    Q -- sim --> U["Só unidades, mostradas em unpricedUnits"]
```

Numa leitura de 90 dias da loja, em 04/12/2026, apareceram `UNPAID`, `PROCESSED`, `SHIPPED`,
`TO_CONFIRM_RECEIVE`, `COMPLETED`, `CANCELLED` e `TO_RETURN`.

A receita é **bruta**: não usa o total do pedido (que inclui frete) e não desconta taxas da Shopee.
Um status fora da lista nunca vira venda.

## Ciclo de vida do pedido na Shopee*

As transições vêm de documentação de terceiros.

```mermaid
stateDiagram-v2
    [*] --> UNPAID
    UNPAID --> READY_TO_SHIP : pago
    UNPAID --> INVOICE_PENDING : aguarda nota
    INVOICE_PENDING --> READY_TO_SHIP
    UNPAID --> CANCELLED
    READY_TO_SHIP --> PROCESSED
    PROCESSED --> RETRY_SHIP : coleta falhou
    RETRY_SHIP --> SHIPPED
    PROCESSED --> SHIPPED
    SHIPPED --> TO_CONFIRM_RECEIVE : entregue
    TO_CONFIRM_RECEIVE --> COMPLETED
    SHIPPED --> COMPLETED
    READY_TO_SHIP --> IN_CANCEL
    IN_CANCEL --> CANCELLED
    IN_CANCEL --> READY_TO_SHIP : recusado
    TO_CONFIRM_RECEIVE --> TO_RETURN : devolução
    TO_RETURN --> COMPLETED
    TO_RETURN --> CANCELLED
```

## Como ler o resumo

`GET /orders/summary?period=7d|30d|90d` cobre os dias de São Paulo, incluindo hoje.

| Campo | Significado |
| --- | --- |
| `totalOrders`, `unitsSold`, `grossRevenue` | totais dos pedidos que contam como venda |
| `items` | a mesma conta por produto e variação |
| `unpricedUnits` | unidades de combo sem valor por item* |
| `coveredFrom`, `lastSyncedAt` | início e fim da cobertura |
| `complete` | `false` quando os dados não cobrem o período pedido até ontem |
| `failedOrders` | pedidos que ainda não puderam ser gravados |
