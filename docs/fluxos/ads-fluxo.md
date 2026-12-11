# Fluxo e regras de Ads

Como o módulo `ads` funciona. Os pontos marcados com `*` dependem de um comportamento da Shopee que
não foi observado na loja. O módulo só lê: não cria, pausa, edita anúncio nem gasta crédito.

## Caminho de uma requisição

```mermaid
sequenceDiagram
    participant C as Cliente ou relógio
    participant A as modules/ads
    participant S as modules/shopee.connection
    participant X as API Shopee
    participant P as PrismaService
    C->>A: 1. POST /marketing/sync ou job das 02:00
    A->>S: 2. sessão da loja
    S->>X: 2. lista de campanhas, configuração e desempenho
    A->>P: 3. campanhas, um registro por campanha e dia, log
    A-->>C: log do sync
    C->>A: 4. campanhas, desempenho, resumo, alertas, logs
    A->>P: 4. leitura do usuário e da loja conectada
    A->>S: 5. saldo, na hora
    S->>X: 5. get_total_balance
```

| Rota | Para quê |
| --- | --- |
| `POST /marketing/sync` | sincronizar os últimos `days` (1 a 180, padrão 30), contando hoje |
| `GET /marketing/sync/logs` | histórico dos syncs |
| `GET /marketing/campaigns?status=&period=` | campanhas com os números do período, por gasto |
| `GET /marketing/campaigns/:campaignId/performance?period=` | uma campanha dia a dia |
| `GET /marketing/summary?period=` | a loja inteira: soma das campanhas |
| `GET /marketing/balance` | saldo de créditos, consultado na Shopee |
| `GET /marketing/alerts` | o que precisa de ação |

`period` é `today`, `7d`, `30d` (padrão) ou `90d`, em dias de São Paulo, incluindo hoje. Saldo e
alertas aceitam 10 chamadas por minuto por usuário.

## Métricas

Só contagens e dinheiro são gravados. As razões são calculadas na consulta, sempre sobre as **somas**
do período.

Exemplo da tabela: um dia com 1.211 impressões, 31 cliques, R$ 6,01 de gasto, 1 pedido direto e
R$ 20,90 de venda direta.

| Métrica | Campo | Pergunta que responde | Conta | Exemplo | Vem vazia (`null`) quando | Onde aparece |
| --- | --- | --- | --- | --- | --- | --- |
| Gasto | `expense` | Quanto o anúncio custou? | soma | R$ 6,01 | nunca | lista, resumo e dia a dia |
| Impressões | `impressions` | Quantas vezes apareceu? | soma | 1.211 | nunca | lista, resumo e dia a dia |
| Cliques | `clicks` | Quantas visitas trouxe? | soma | 31 | nunca | lista, resumo e dia a dia |
| CTR | `ctr` | O anúncio chama clique? | cliques ÷ impressões | 0,0256 (2,56%) | sem impressão | lista, resumo e dia a dia |
| Custo por clique | `costPerClick` | Quanto custa cada visita? | gasto ÷ cliques | R$ 0,19 | sem clique | lista, resumo e dia a dia |
| Pedidos | `directOrders` | Quantos pedidos vieram? | soma | 1 | nunca | direto: lista, resumo e dia a dia; broad: só dia a dia |
| Itens | `directItems` | Quantas unidades? | soma | 1 | nunca | só dia a dia (direto e broad) |
| GMV | `directGmv` | Quanto vendeu? | soma | R$ 20,90 | nunca | direto: lista, resumo e dia a dia; broad: só dia a dia |
| ROAS | `directRoas` | Quanto volta por real gasto? | GMV ÷ gasto | 3,4775 | sem gasto | direto: lista, resumo e dia a dia; broad: só dia a dia |
| ACOS | `directAcos` | Quanto da venda foi para o anúncio? | gasto ÷ GMV | 0,2876 (28,8%) | sem venda | direto: lista, resumo e dia a dia; broad: só dia a dia |
| Taxa de conversão | `directConversionRate` | Quem clica compra? | pedidos ÷ cliques | 0,0323 (3,2%) | sem clique | direto: lista, resumo e dia a dia; broad: só dia a dia |
| Custo por pedido | `directCostPerOrder` | Quanto custa cada pedido? | gasto ÷ pedidos | R$ 6,01 | sem pedido | direto: lista, resumo e dia a dia; broad: só dia a dia |

Razões vêm como fração com 4 casas; custos, em reais com 2 casas. Vazio não é zero: "gastou e não
vendeu" tem ACOS vazio, não ACOS zero.

### Direto e broad

| | Prefixo | Onde aparece |
| --- | --- | --- |
| Direto | `direct` | lista, resumo e desempenho diário (itens só no diário) |
| Broad | `broad` | só no desempenho diário |

Na Shopee, a venda direta é a do produto anunciado e a broad inclui outros produtos da loja comprados
depois do clique*. CTR e custo por clique são um só, porque gasto e cliques não se dividem.

A Shopee atribui um pedido ao anúncio até
[7 dias depois do clique](https://ads.shopee.co.th/learn/faq/73/62), então pedidos e vendas dos
últimos dias ainda podem subir.

### Como ler em conjunto

Leituras comuns, não regras do sistema:

| Sinal | Costuma indicar |
| --- | --- |
| CTR baixo | título, foto ou preço não chamam |
| CTR alto e conversão baixa | o anúncio atrai, a página ou o preço não fecham |
| Custo por clique subindo | o tráfego está encarecendo |
| Custo por pedido maior que a margem do produto | cada venda dá prejuízo |

### Nomes na resposta da Shopee

`direct_order` e `direct_order_amount` são pedidos e itens; `direct_roi` é o ROAS; `direct_cir` é o
ACOS; `direct_cr` é a conversão; `cpdc` e `cpc` são gasto por **pedido** direto e broad. Apesar do
nome, o `cpc` da Shopee não é custo por clique.

### Dados da campanha

Nome, tipo, posicionamento, status, produtos (`itemIds`), orçamento (`budget`), início e fim. São o
valor atual, sem histórico. `budget` é mostrado como a Shopee manda; há campanha ativa com 0
gastando, e o sentido do 0 não foi confirmado*. `endsAt` vazio é campanha sem data de fim.

## O sync

```mermaid
flowchart TD
    A[Grava o log] --> B[Lista todas as campanhas]
    B -- falhou --> Z[Log failed; nada é marcado como removido]
    B --> C[Marca quem saiu da listagem]
    C --> D[Configuração em lotes de 100]
    D --> E[Desempenho em lotes de 100, em janelas de até 30 dias]
    E --> F{Lote recusado?}
    F -- sim --> G[Divide ao meio até isolar a campanha]
    F -- não --> H{Um dia para cada data da janela, todos legíveis?}
    G --> H
    H -- não --> I[Falha da campanha: nada dela é gravado na janela]
    H -- sim --> J[Grava ou substitui cada dia]
    I --> K[Fecha o log]
    J --> K
```

- Entre chamadas de ads há pelo menos 200 ms; entre quaisquer duas do processo, 120 ms.
- Sem resposta ou com limite excedido, a chamada é repetida após 1 s, 3 s e 9 s. Cinco falhas seguidas
  encerram o sync.
- Nada é apagado. Só um dia recebido inteiro substitui o gravado.
- Se a Shopee continuar recusando o token depois de renovado, o sync para na hora e responde 502, sem
  dividir lotes.
- Um sync por usuário de cada vez. Se a loja da conta mudar ou a conexão cair, o sync para.

```mermaid
stateDiagram-v2
    [*] --> rodando : sync começa
    rodando --> success : sem erro
    rodando --> partial : erro e alguma campanha gravada
    rodando --> failed : erro e nada gravado
    rodando --> rodando : processo morre, o log fica sem fim
```

## Job diário e dias perdidos

| | Manual | Job |
| --- | --- | --- |
| Disparo | `POST /marketing/sync` | 02:00 de `America/Sao_Paulo` |
| Período | últimos `days`, contando hoje | D-8 a D-1 |
| Recua se houver buraco | sim | sim |

Um dia está **coberto** quando um sync que terminou a listagem o leu depois de ele acabar.

```mermaid
flowchart TD
    A[Sync manual ou job] --> B{Há dia não coberto depois do primeiro coberto e antes do período?}
    B -- sim --> C[O período começa nele, no máximo 179 dias atrás]
    B -- não --> D[Lê o período normal]
```

Exemplo: o job rodou pela última vez no dia 01 e o usuário volta no dia 21 pedindo 7 dias.

```mermaid
gantt
    title O sync manual de 7 dias lê desde o primeiro dia perdido
    dateFormat YYYY-MM-DD
    axisFormat %d
    section Já coberto
    Até o dia 30 do mês anterior :done, 2026-11-25, 2026-12-01
    section Um único sync manual
    Dias perdidos :2026-12-01, 2026-12-15
    Os 7 dias pedidos :2026-12-15, 2026-12-22
```

- Ligar a API não busca nada, e loja nunca sincronizada não busca histórico sozinha.
- A Shopee guarda cerca de 6 meses: o que passar disso sem ser copiado se perde.
- Falha de **uma campanha** não faz o período recuar. Se o dia for mais antigo que D-8, só um sync
  manual que o inclua tenta de novo.

## O dado está completo?

Lista, desempenho, resumo e alertas trazem:

| Campo | Significado |
| --- | --- |
| `complete` | `true` só se todos os dias passados do período estão cobertos e não há campanha com falha |
| `lastSyncedAt` | fim do último sync que não falhou |
| `failedCampaigns` | campanhas com dia do período que ainda não pôde ser lido |

Para `period=today`, é preciso um sync feito hoje que inclua hoje: o job das 02:00 não conta, porque
lê até ontem. Uma falha some quando um sync posterior relê aqueles dias daquela campanha.
`complete: false` é um aviso: nenhum dado é apagado por causa dele.

## Campanha que sai da listagem

```mermaid
flowchart TD
    A[Campanha gravada não veio na listagem] --> B[isListed false; o histórico fica]
    B --> C{Faz até 8 dias da última listagem em que veio?}
    C -- não --> D[Não é mais pedida]
    C -- sim --> E[Desempenho pedido em chamada separada]
    E -- respondeu --> F[Dias gravados]
    E -- recusou* --> G{Há dia não lido até ela sumir?}
    G -- sim --> H[Falha campaign_removed nesses dias: período incompleto]
    G -- não --> I[Nada fica pendente]
```

Uma campanha criada e apagada entre dois syncs nunca aparece.

## Status da campanha*

O sistema grava o status como a Shopee manda. As transições são inferidas dos nomes.

```mermaid
stateDiagram-v2
    [*] --> scheduled : início futuro
    [*] --> ongoing : criada
    scheduled --> ongoing
    ongoing --> paused
    paused --> ongoing
    ongoing --> ended : termina o prazo
    ongoing --> closed : encerrada
    paused --> closed : encerrada
    ongoing --> deleted : apagada
```

Em 04/12/2026 a loja tinha `ongoing`, `paused`, `ended` e `closed`. O filtro `status=ended` não inclui
`closed`.

## Alertas

| Alerta | Dispara quando | Período |
| --- | --- | --- |
| `no_conversion` | campanha ativa gastou e não teve pedido direto | D-7 a D-1 |
| `low_roas` | campanha ativa gastou e o ROAS direto ficou abaixo de 1,0 | D-30 a D-1 |
| `low_balance` | saldo menor que 2 dias do gasto médio | média dos dias cobertos de D-7 a D-1 |

"Ativa" é status `ongoing` e presente na listagem. Hoje não entra, porque ainda não fechou. Uma
campanha pode receber os dois primeiros. ROAS exatamente 1,0 não alerta, e ROAS 1,0 não significa
lucro: a venda só empata com o gasto em anúncio, sem contar produto e taxas.

```mermaid
flowchart TD
    A[GET /marketing/alerts] --> B[Avalia as campanhas com o que está gravado]
    A --> C{Conseguiu o saldo e há dia coberto na semana?}
    C -- não --> N[balanceChecked false]
    C -- sim --> D{Saldo menor que 2 médias?}
    D -- sim --> L[Alerta low_balance]
    D -- não --> E{Há campanha com falha na semana?}
    E -- sim --> N
    E -- não --> O[balanceChecked true, sem alerta]
```

**Lista vazia só significa "tudo bem" com `complete` e `balanceChecked` verdadeiros.**

Nos alertas, uma campanha cuja configuração não pôde ser lida também deixa `complete` falso e entra em
`failedCampaigns`, porque o status dela pode estar velho ou vazio. Na lista e no resumo, `complete`
fala só das métricas.

Não há alerta de orçamento, ACOS, conversão ou custo por clique.

## No radar

Pontos conhecidos que ficaram como estão, por decisão, e podem ser revistos.

### A lista pode mostrar status vazio ou antigo

Configuração (nome, status, produto, orçamento, datas) e desempenho são pedidos separados à Shopee.
Se o desempenho vem e a configuração de uma campanha não, a lista mostra números certos com o status
anterior, ou sem status e sem nome se a campanha é nova.

```mermaid
flowchart TD
    A[Sync] --> B{Configuração veio?}
    B -- sim --> C[Status atualizado]
    B -- "não: sem resposta após as repetições, recusada ou campanha fora da resposta*" --> D[Fica o status anterior, ou nenhum]
    D --> E["Lista: complete true; filtro status=ongoing pode deixar a campanha de fora"]
    D --> F["Alertas: complete false"]
    D --> G["Log: partial, com a campanha"]
    D --> H[O próximo sync que conseguir a configuração corrige]
```

- **Exemplo:** campanha pausada é reativada e o sync seguinte não consegue a configuração. Ela aparece
  como pausada, já com o gasto novo.
- **Não afeta** gasto, pedidos, vendas nem o histórico.
- **Não observado:** em 04/12/2026 a configuração veio para as 66 campanhas da loja.
- **Decisão (05/12/2026):** deixar assim.
- **Se passar a incomodar:** marcar na lista a campanha afetada, por exemplo com `statusOutdated: true`.
