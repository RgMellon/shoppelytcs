# Conversa sobre um produto

`POST /insights/products/:itemId/questions` (produto na URL) e `POST /insights/questions` (produto pelo
nome, `itemId` opcional no corpo) recebem uma pergunta e devolvem texto. O modelo (Gemini)
escolhe quais dados consultar, escreve e opina. **Todo número é calculado pelo sistema** e conferido
antes de sair. Nada é gravado. Os valores deste documento são inventados.

Contrato para o front: [front-chat-contrato.md](front-chat-contrato.md).

## Caminho de uma pergunta

```mermaid
sequenceDiagram
    participant C as Front
    participant I as insights
    participant G as Gemini
    participant P as profitability
    C->>I: pergunta, histórico, datas
    I->>P: o produto é deste usuário? (com itemId)
    I->>G: pergunta e ferramentas
    G-->>I: pede uma ferramenta
    I->>P: calcula
    P-->>I: números
    I->>G: resultado já formatado
    G-->>I: texto
    I->>I: confere os números e põe os avisos
    I-->>C: answer, periods, complete, catalogSyncedAt, figures
```

## Achar o produto pelo nome

Só na rota `POST /insights/questions` sem `itemId`. O modelo recebe a ferramenta `find_product(name)` e
só informa texto. A busca é feita pelo sistema, nos produtos ativos do usuário.

```mermaid
flowchart TD
    A["pergunta sem itemId"] --> B["o modelo pede find_product(name)"]
    B --> C{"name só tem palavras da pergunta ou do histórico?"}
    C -- não --> E["erro para o modelo"]
    C -- sim --> D{"quantos produtos contêm todas as palavras?"}
    D -- um --> F["fixa o produto e segue para as ferramentas de números"]
    D -- dois ou mais --> G["200 choose_product, ambiguous, até 10 candidatos"]
    D -- nenhum --> H["200 choose_product, not_found, até 5 sugestões"]
    A --> I{"o modelo respondeu sem ferramenta?"}
    I -- sim --> J["200 choose_product, unspecified"]
    G --> K["o front reenvia a pergunta com o itemId escolhido"]
    H --> K
```

| Regra | Exemplo |
| --- | --- |
| A busca ignora maiúsculas, acentos e pontuação, e a palavra pode estar no meio do nome | "xpto" acha "Saboneteira XPTÓ" |
| Singular e plural contam como a mesma palavra | "escovas de dentes" acha "Porta Escova Dente" |
| `de`, `da`, `do`, `das`, `dos`, `em`, `com`, `para` e `pra` são ignoradas | "copo de vidro" não sugere "Árvore de Natal" |
| As sugestões vêm primeiro as com mais palavras em comum | |
| Erro de digitação não é corrigido | "escvoa" não acha |
| Resolve só quando exatamente um produto contém todas as palavras | "escova" com "Escova" e "Escova Dupla" pede a escolha |
| Produto inativo não entra | produto que saiu da Shopee não é achado pelo nome |
| Com `itemId` não há busca: o produto é o dele, só nessa pergunta | a escolha de um candidato |
| Dois produtos com o mesmo nome exato não se separam pelo nome: cada pergunta de continuação pede a escolha de novo, a menos que o front reenvie o `itemId` | duas "Saboneteira XPTO" |
| Na rota nova, o texto termina com `Produto: <nome>.`, também quando o `itemId` veio da escolha de um candidato; a rota com o produto na URL não traz a linha | "Produto: Saboneteira XPTÓ." |
| Cada pergunta acha o produto de novo; na continuação o nome vem do `history` | "e os gastos?" depois de uma resposta com `Produto:` |
| Uma pergunta resolve um produto só | outro `find_product` na mesma pergunta recebe erro |

Os candidatos nunca vão ao modelo: só o nome do produto resolvido volta a ele.

### Variação

`sales_and_profit`, `unit_margin` e `selling_prices` aceitam `variant`. Sem ele, vêm todas as variações.
Com ele, vêm as que contêm todas as palavras, e `total`, `shopAds` e `productAds` continuam sendo do
produto inteiro. Se nenhuma casa, o modelo recebe os nomes das variações. `ads_performance` não tem
`variant`: o ads é do produto.

## Qual período vale

```mermaid
flowchart TD
    A["Ferramenta pedida"] --> M{"unit_margin?"}
    M -- sim --> N["sem período: usa o preço atual"]
    M -- não --> B{"o modelo mandou from/to?<br/>(a pergunta disse um período)"}
    B -- sim --> C{"válido, até ontem, até 90 dias?"}
    C -- sim --> D["usa o do modelo"]
    C -- não --> E["erro para o modelo, nada é calculado"]
    B -- não --> F{"o front mandou from/to?"}
    F -- sim --> G["usa o do front"]
    F -- não --> H["últimos 7 dias fechados de São Paulo"]
```

Datas inválidas vindas do front respondem 400 antes de qualquer chamada ao modelo.

## Ferramentas e contas

| Ferramenta | Conta |
| --- | --- |
| `sales_and_profit` | lucro = receita − taxa − produção − ads. Margem = lucro ÷ receita |
| `unit_margin` | sobra = preço atual − taxa da faixa − custo unitário |
| `ads_performance` | ROAS = vendas diretas ÷ gasto. ROAS de equilíbrio = receita ÷ (receita − taxa − produção). Custo por pedido direto = gasto ÷ pedidos diretos |
| `selling_prices` | vendas agrupadas por variação, preço e promoção |

A taxa e o custo seguem [profitability-fluxo.md](fluxos/profitability-fluxo.md).

### Rateio do ads entre variações

Só existe no chat; as telas de lucro continuam sem rateio. É por unidades vendidas, em centavos, e a
soma bate com o total. Os centavos que sobram vão para os maiores restos.

```mermaid
flowchart LR
    A["ads do produto: R$ 50,01"] --> B["Azul: 3 un. → R$ 37,51"]
    A --> C["Verde: 1 un. → R$ 12,50"]
```

Sem nenhuma venda no período não há rateio: o ads fica só no total.

### Vendas necessárias sem ads

```mermaid
flowchart TD
    A["lucro com ads"] --> B{"lucro > 0 e sobra média > 0?"}
    B -- não --> C["null"]
    B -- sim --> D["lucro ÷ sobra média por unidade antes do ads,<br/>arredondado para cima"]
```

Exemplo: lucro R$ 200,00 e sobra média R$ 28,00 → 7,14 → **8 vendas**.

## Conferência dos números

```mermaid
flowchart TD
    T["texto do modelo"] --> F{"alguma ferramenta respondeu?"}
    F -- não --> X["502 unverified_answer"]
    F -- sim --> N{"todo número está nos resultados?"}
    N -- sim --> OK["200"]
    N -- não --> R{"já pediu reescrita?"}
    R -- não --> P["pede uma reescrita"] --> T
    R -- sim --> X
```

| Regra | Exemplo |
| --- | --- |
| `R$` só confere com valor em reais; `%` só com percentual | "20%" não passa porque há "20" unidades |
| Negrito e itálico são desconsiderados; "mil", "milhão" e "k" multiplicam o número | "R$ 5,00 mil" não confere com `R$ 5,00` |
| O sinal é ignorado | "prejuízo de R$ 5,00" confere com `-R$ 5,00` |
| Datas dos períodos, de hoje e do catálogo são aceitas | "01/12", "1 de dezembro" |
| Número que está só na pergunta ou no histórico não vale | "sim, R$ 500" é recusado |

**O que a conferência não garante:** ela prova que o número saiu de alguma consulta, não que o texto
o ligou à coisa certa (trocar o lucro de uma variação pelo de outra passaria). Número escrito por
extenso também não é conferido.

## Avisos fixos

O sistema acrescenta ao fim do texto, nesta ordem:

| Linha | Quando |
| --- | --- |
| Período ou períodos | alguma consulta teve período |
| Dados incompletos, com o motivo | `complete` falso |
| Ressalva de que parte das vendas aconteceria sem o anúncio | usou `ads_performance` |
| Data do catálogo | usou `unit_margin` |
| `Produto: <nome>.` | rota nova, com ou sem `itemId` |

`complete` fica falso quando: pedidos ou ads não estão sincronizados em todo o período, há pedido que
falhou, há item de combo com preço zero, falta custo ou falta preço. Nesse caso o modelo é instruído a
não concluir nem sugerir aumento de ads.

## Limites e erros

| Situação | Resposta |
| --- | --- |
| `itemId` de outra conta | 404, sem chamar o modelo |
| `itemId` inválido | 400 |
| nome com dois ou mais produtos, nenhum, ou pergunta sem produto | 200 `choose_product`, sem chamar o modelo de novo |
| pergunta vazia ou acima de 500; histórico acima de 10 trocas; datas inválidas | 400 |
| mais de 10 perguntas por minuto, somando as duas rotas | 429 |
| número não conferido | 502 `unverified_answer` |
| Gemini com erro, bloqueio, texto vazio, mais de 30 s por chamada, ou mais de 5 chamadas (6 sem `itemId`) | 502 `model_unavailable` |
| sem `GEMINI_API_KEY` | 503 `model_not_configured` |

## O que sai para o Google

A pergunta, o histórico, o nome das variações e os agregados do produto, mais o total de
ads da loja. Não vão dados de comprador, número de pedido, e-mail, token ou chave no corpo. Toda
chamada leva `store: false`.

## Onde está no código

| Regra | Arquivo |
| --- | --- |
| rotas, validação e limite | `src/modules/insights/interface/` |
| laço com o modelo | `src/modules/insights/application/use-cases/ask-product-question.use-case.ts` |
| conferência, avisos, período, instruções, formato, busca por nome (`product-match.ts`), variação (`variant-pick.ts`) | `src/modules/insights/domain/` |
| produtos do usuário, pela consulta do catalog | `src/modules/insights/infra/sources/catalog.product-catalog.ts` |
| Gemini | `src/modules/insights/infra/gemini/gemini.chat-model.ts` |
| contas das quatro ferramentas | `src/modules/profitability/domain/product-figures.ts` |

Decisões: [ADR-031](adrs/ADR-031-modulo-insights.md), [ADR-026](adrs/ADR-026-modelo-atras-de-porta.md) e [ADR-027](adrs/ADR-027-chat-por-nome-do-produto.md).
