# Fluxo do Catalog

```mermaid
sequenceDiagram
    participant C as Cliente
    participant K as modules/catalog
    participant S as modules/shopee.connection
    participant X as API Shopee
    participant P as PrismaService
    C->>K: 1. POST /catalog/sync
    K->>S: 2. sessão da loja
    S->>X: 2. get_item_list, get_item_base_info, get_model_list
    K->>P: 3. upsert, inativação e estado do sync
    K-->>C: resumo
    C->>K: 4. listagem e custos
    K->>S: 4. loja conectada
    K->>P: 4. lê e grava custo
```

1. A requisição autenticada entra em `modules/catalog`.
2. `modules/catalog` abre em `modules/shopee.connection` uma sessão presa à loja conectada e, por ela, chama os três endpoints de produto. Se a loja da conta mudar no meio, o sync para com `shopee_shop_changed`.
3. Produtos e variações são gravados, o que saiu da Shopee é marcado como inativo (nada é apagado) e o resultado do sync fica registrado.
4. Leituras e custos filtram pelo usuário e pela loja conectada.
