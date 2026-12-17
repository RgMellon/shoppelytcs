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

## Sincronização

Só manual, por `POST /catalog/sync`: não há job. Responde quando termina.

```mermaid
flowchart TD
    A["lista os itens NORMAL da loja"] --> B["para cada um: dados base e variações"]
    B --> C{"leu e gravou?"}
    C -->|"sim"| D["grava produto e variações"]
    C -->|"não"| E["conta em productsFailed"]
    E --> F{"5 falhas seguidas?"}
    F -->|"sim"| G["para; nada é inativado"]
    F -->|"não"| B
    D --> B
    B -->|"fim da lista"| H{"há produto gravado fora da lista?"}
    H -->|"não"| Z["fecha o sync"]
    H -->|"sim"| I["lista de novo, para confirmar"]
    I -->|"falhou"| J["partial; nada é inativado"]
    I -->|"ok"| K["inativa quem faltou nas duas listas"]
    K --> Z
```

| Situação | Efeito |
| --- | --- |
| produto saiu da lista (apagado, ocultado, banido) | vira `INACTIVE`; o custo fica |
| produto volta | é regravado como ativo |
| variação não veio no produto lido | fica inativa; o custo fica |
| produto sem variações | ganha uma variação `modelId` `0` |
| produto com variações e alguma ilegível | o produto inteiro conta como falha e o gravado não muda |

| `status` | Quando |
| --- | --- |
| `success` | sem erros |
| `partial` | houve erro e algum produto foi salvo, ou a segunda lista falhou |
| `failed` | houve erro e nada foi salvo |

- `lastSyncedAt` só avança quando a lista inteira foi percorrida e o resultado não é `failed`.
- Uma chamada que falha é repetida após 1 s e 3 s.
- Um sync por usuário de cada vez: o segundo recebe `409 sync_already_running`.

## Custo da variação

Serve para qualquer ramo. O lojista informa dois valores por variação: `unitCost`, quanto custa ter
uma unidade (produzir ou comprar), e `packagingCost`, a embalagem. A embalagem fica separada para um
dia mostrar quanto se gasta com ela. A taxa da Shopee não faz parte do custo: ela é calculada no
[lucro](profitability-fluxo.md#taxa-da-shopee).

```mermaid
flowchart TD
    B["PUT do custo"] --> X{"campo desconhecido ou antigo,<br/>negativo ou com mais de 2 casas?"}
    X -->|"sim"| E["400"]
    X -->|"não"| V{"nenhum valor de custo?"}
    V -->|"sim"| E1["400 empty_cost"]
    V -->|"não"| G["grava o custo inteiro:<br/>o que não veio fica null"]
```

| `unitCost` | `packagingCost` | `isComplete` |
| --- | --- | --- |
| 89,90 | 2,00 | `true` |
| 0 | 0 | `true` (brinde, sem embalagem) |
| 10,00 | `null` | `false` |
| `null` | 1,00 | `false` |

- Um custo é completo (`isComplete`) com `unitCost` e `packagingCost`; `0` vale.
- Os campos do custo 3D (`filamentGrams`, `filamentPricePerKg`, `energyCost`, `failureReserve`,
  `filamentCost`, `shopeeFeePct`) enviados no `PUT`, mesmo como `null`, retornam 400.
- No kit, informe o custo do kit inteiro.
- Os custos 3D que já existiam foram convertidos por `20261211200000_unit_cost`: `unitCost` = gramas
  × preço do quilo ÷ 1000 (meio centavo para cima) + energia + reserva de falha. A migração
  `20261211210000_drop_3d_cost_columns` apagou as colunas antigas. Motivos no
  [ADR-029](../adrs/ADR-029-custo-unitario.md).

| Regra | Arquivo em `src/modules/catalog` |
| --- | --- |
| custo completo | `domain/product-cost.ts` |
| corpo vazio | `application/use-cases/save-cost.use-case.ts` |
| campos aceitos e limites | `interface/dto/cost.dto.ts` |
