# Conversa sobre um produto

`POST /insights/products/:itemId/questions` recebe uma pergunta e devolve texto. O modelo (Gemini)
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
    I->>P: o produto é deste usuário?
    I->>G: pergunta e ferramentas
    G-->>I: pede uma ferramenta
    I->>P: calcula
    P-->>I: números
    I->>G: resultado já formatado
    G-->>I: texto
    I->>I: confere os números e põe os avisos
    I-->>C: answer, periods, complete, catalogSyncedAt, figures
```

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

A taxa e o custo seguem [profitability-fluxo.md](profitability-fluxo.md).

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

`complete` fica falso quando: pedidos ou ads não estão sincronizados em todo o período, há pedido que
falhou, há item de combo com preço zero, falta custo ou falta preço. Nesse caso o modelo é instruído a
não concluir nem sugerir aumento de ads.

## Limites e erros

| Situação | Resposta |
| --- | --- |
| produto de outra conta | 404, sem chamar o modelo |
| pergunta vazia ou acima de 500; histórico acima de 10 trocas; datas inválidas | 400 |
| mais de 10 perguntas por minuto | 429 |
| número não conferido | 502 `unverified_answer` |
| Gemini com erro, bloqueio, texto vazio, mais de 30 s por chamada, ou mais de 5 chamadas | 502 `model_unavailable` |
| sem `GEMINI_API_KEY` | 503 `model_not_configured` |

## O que sai para o Google

A pergunta, o histórico, o nome das variações e os agregados do produto, mais o total de
ads da loja. Não vão dados de comprador, número de pedido, e-mail, token ou chave no corpo. Toda
chamada leva `store: false`.

## Onde está no código

| Regra | Arquivo |
| --- | --- |
| rota e validação | `src/modules/insights/interface/` |
| laço com o modelo | `src/modules/insights/application/use-cases/ask-product-question.use-case.ts` |
| conferência, avisos, período, instruções, formato | `src/modules/insights/domain/` |
| Gemini | `src/modules/insights/infra/gemini/gemini.chat-model.ts` |
| contas das quatro ferramentas | `src/modules/profitability/domain/product-figures.ts` |

Decisões: [ADR-025](adrs/ADR-025-modulo-insights.md) e [ADR-026](adrs/ADR-026-modelo-atras-de-porta.md).
