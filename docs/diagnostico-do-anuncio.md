# Diagnóstico do anúncio

O lojista escolhe um produto e recebe uma lista de sinais: se a Shopee bloqueou ou limitou o
anúncio, o que no anúncio está fora do padrão, como o mercado está reagindo (vendas e Ads) e como a
loja está nas metas da própria Shopee. Se pedir, recebe também sugestões da IA (títulos, descrição,
crítica das fotos e 4 prompts de imagem). Nada é guardado nem escrito na Shopee: cada
chamada lê de novo.

## Rota

`GET /insights/products/:itemId/diagnosis` (JWT obrigatório)

```json
{
  "itemId": "100",
  "name": "Saboneteira",
  "checkedAt": "2026-12-13T21:00:00.000Z",
  "signals": [
    {
      "pillar": "shop",
      "code": "late_shipment_rate",
      "status": "problem",
      "source": "shopee",
      "value": 6,
      "reference": { "value": 5, "comparator": "<" }
    }
  ],
  "keywords": [
    { "keyword": "saboneteira banheiro", "searchVolume": 500, "inTitle": true, "inFirst45": true }
  ],
  "reviews": [
    { "rating": 5, "text": "Chegou certinho", "date": "2026-12-06T05:46:40.000Z" }
  ]
}
```

- `keywords`: as 5 palavras de maior volume de busca entre as que a Shopee sugere para o item com
  `quality_score` 8 ou mais. `inTitle` quando todas as palavras do termo estão no título (palavra
  inteira, sem acento, sem diferença de maiúsculas); `inFirst45` quando, além disso, a primeira
  palavra do termo começa antes do 46º caractere.
- `reviews`: até 50 avaliações, mais recentes primeiro, só com nota, texto e data. O nome do
  comprador nunca sai da fonte.

| Campo | Valores |
| --- | --- |
| `pillar` | `block` (bloqueio), `listing` (anúncio), `market` (mercado), `shop` (loja) |
| `status` | `problem`, `attention`, `not_enough_data`, `ok` - a lista vem nessa ordem |
| `source` | `shopee` quando a regra é da própria Shopee; `reference` quando é um valor de referência nosso |

| Status | Quando |
| --- | --- |
| `200` | diagnóstico pronto |
| `400` | `itemId` não é um número |
| `401` | sem JWT |
| `404 product_not_found` | a loja conectada não tem o item (a Shopee responde `error_param` ou lista vazia) |
| `409`/`403` | erros de conexão com a Shopee já existentes (não conectado, reconectar, loja trocada) |
| `502 shopee_request_failed` | a Shopee não devolveu o status ou os dados base do anúncio |
| `429` | mais de 10 chamadas por minuto nas rotas do insights |

Um item fora do catálogo local (por exemplo, banido e por isso nunca sincronizado) é diagnosticado
mesmo assim, só sem os sinais de mercado e de estoque: quem diz se o item é da loja é a Shopee, chamada com a sessão da loja do usuário.

## Fluxo

```mermaid
sequenceDiagram
    participant F as Front
    participant C as InsightsController
    participant U as DiagnoseListingUseCase
    participant L as ShopeeListingSource
    participant S as SHOPEE_PACER
    participant G as ShopeeShopGateway
    participant K as PRODUCT_CATALOG
    participant P as PRODUCT_FIGURES
    participant R as Regras (domain)
    F->>C: GET /insights/products/:itemId/diagnosis
    C->>U: userId (JWT), itemId
    U->>L: read(userId, itemId)
    L->>S: espera a vez
    L->>G: GET product/get_item_violation_info
    alt error_param ou lista vazia
        L-->>U: null
        U-->>F: 404 product_not_found
    end
    L->>G: GET product/get_item_base_info
    par uma tentativa cada, esperando o pacer
        L->>G: GET product/get_attribute_tree
        L->>G: GET product/get_item_extra_info
        L->>G: GET product/get_comment
        L->>G: GET ads/get_recommended_keyword_list
        L->>G: GET account_health/get_shop_performance
    end
    L-->>U: anúncio, sem nome de comprador
    U->>K: variações e estoque, se o produto já foi sincronizado
    opt produto no catálogo
        U->>P: unidades de 7 e 30 dias; impressões, cliques e ROAS de 30 dias
    end
    U->>R: keywordMatches, blockSignals, listingSignals, marketSignals, shopSignals, bySeverity
    U-->>F: sinais, problemas primeiro, palavras-chave e avaliações
```

As leituras do status e dos dados base do anúncio tentam de novo como os syncs (exceto `error_param`, que é "não é da
sua loja"). As leituras secundárias (árvore de atributos, extra info, avaliações, palavras-chave e saúde da
loja) são tentadas uma vez: se falham, os
sinais delas saem `not_enough_data` e o resto responde normalmente.

## Sinais

| Sinal | Pilar | Fonte | Regra |
| --- | --- | --- | --- |
| `item_status` | block | shopee | `BANNED`, `SHOPEE_DELETE` → problem; `REVIEWING` (em análise), `UNLIST` (oculto pelo lojista), `SELLER_DELETE` (apagado pelo lojista) → attention; `NORMAL` → ok; valor desconhecido → attention. `value` traz todos os campos que a Shopee devolveu, menos id e nome |
| `deboost` | block | shopee | `true` → problem; `false` → ok. `value` igual ao de `item_status` |
| `title_keywords` | listing | reference | nenhuma das 5 palavras de `keywords` com `inFirst45` → attention; alguma → ok; a Shopee não sugeriu palavras (ou a leitura falhou) → not_enough_data. `value` traz as que estão nos 45 primeiros caracteres |
| `mandatory_attributes` | listing | shopee | atributo obrigatório de primeiro nível da categoria vazio no anúncio → problem, com os nomes em português; senão ok |
| `optional_attributes` | listing | reference | menos da metade dos opcionais de primeiro nível preenchida → attention; `value` `{ filled, total }` (9 de 19 → attention, 10 de 19 → ok) |
| `rating` | listing | reference | nota menor que 4,5 → attention; sem avaliações → not_enough_data |
| `photos` | listing | reference | menos de 5 fotos → attention |
| `video` | listing | reference | sem vídeo → attention |
| `stock` | listing | reference | variação ativa com estoque 0 → attention, com os nomes; produto fora do catálogo local → not_enough_data |
| `sales_30d` | market | reference | nenhuma unidade vendida nos últimos 30 dias fechados → problem; senão ok. `value` `{ units7d, units30d, views }`: as `views` da Shopee são só para exibir, a janela delas não é conhecida. Pedidos não sincronizados ou produto fora do catálogo → not_enough_data |
| `ads_ctr` | market | reference | com 300 impressões ou mais em 30 dias, cliques ÷ impressões abaixo de 1,5% → attention; menos de 300 → not_enough_data (299 → not_enough_data; 300 com 4 cliques → attention; com 5 → ok) |
| `ads_roas` | market | reference | ROAS de 30 dias abaixo do ROAS de equilíbrio → problem; sem ROAS de equilíbrio ou sem gasto → not_enough_data |
| métrica da loja (`late_shipment_rate`, `response_rate`, ...) | shop | shopee | `value` é o período atual e `reference` a meta da Shopee (`value`, `comparator`); fora da meta → problem, senão ok. Métrica sem período atual é omitida |
| `shop_performance` | shop | shopee | só aparece, como `not_enough_data`, quando a saúde da loja não pôde ser lida |

## Sugestões da IA

`POST /insights/products/:itemId/diagnosis/suggestions` (JWT obrigatório, sem corpo). Só roda quando
o lojista pede. Lê o anúncio de novo na Shopee (a mesma leitura do diagnóstico, sem cache) e manda ao
Gemini as fotos por URL, sem upload, junto com título, descrição, atributos, palavras-chave sugeridas
para o item e avaliações (só nota, texto e data). Nada é gerado nem editado como imagem: a rota
devolve prompts para o lojista colar no gerador que já usa, junto com a foto.

```json
{
  "titles": ["Saboneteira Inox 15 cm"],
  "description": "Saboneteira de inox...",
  "photoCritique": "A capa tem fundo escuro...",
  "imagePrompts": [
    { "photo": "cover", "imageUrl": "https://cf.shopee.com.br/file/a", "prompt": "... Proporção 3:4. Mantenha o produto idêntico ..." },
    { "photo": "existing", "imageUrl": "https://cf.shopee.com.br/file/b", "prompt": "..." },
    { "photo": "new", "imageUrl": "https://cf.shopee.com.br/file/a", "prompt": "..." },
    { "photo": "new", "imageUrl": "https://cf.shopee.com.br/file/a", "prompt": "..." }
  ],
  "unverified": ["8"]
}
```

| Status | Quando |
| --- | --- |
| `200` | sugestões geradas |
| `400` | `itemId` não numérico |
| `404 product_not_found` | a loja do usuário não tem o item (o modelo nem é chamado) |
| `409`/`403`/`502 shopee_request_failed` | os mesmos erros de Shopee do diagnóstico |
| `502 model_unavailable` | o Gemini falhou, demorou mais de 60 s ou respondeu fora do formato |
| `503 model_not_configured` | sem `GEMINI_API_KEY` |
| `429` | o mesmo limite de 10 por minuto do insights |

```mermaid
sequenceDiagram
    participant F as Front
    participant C as InsightsController
    participant U as SuggestListingImprovementsUseCase
    participant L as ShopeeListingSource
    participant R as Regras (domain)
    participant M as GeminiSuggestionModel
    F->>C: POST /insights/products/:itemId/diagnosis/suggestions
    C->>U: userId (JWT), itemId
    U->>L: read(userId, itemId), os mesmos GETs do diagnóstico
    alt item não é da loja
        U-->>F: 404 product_not_found
    end
    U->>R: suggestionData: textos, atributos, palavras-chave, avaliações, plano das 4 fotos
    U->>M: instrução, dados em JSON e fotos por URL
    M-->>U: JSON com títulos, descrição, crítica e 4 prompts
    U->>R: suggestions: filtra, confere números, monta os prompts
    U-->>F: títulos, descrição, crítica, imagePrompts, unverified
```

| Regra (no código, não no modelo) | O que faz |
| --- | --- |
| Frases proibidas | remove a frase que manda duplicar, republicar, apagar e recriar o anúncio ou criar outro anúncio, em todos os textos; um título com isso é descartado. "duplique o anúncio" e "exclua o anúncio" saem; "duplicar a quantidade no kit", "recrie a foto" e "apague o fundo e crie um fundo branco" ficam |
| Número não verificado | título com número que não está nos dados enviados é descartado (podem vir menos de 3); na descrição e na crítica o número fica e é listado em `unverified`. "Kit 2 peças" sem "2" nos dados sai; "15 cm" com atributo `15 CM` fica. Contam título, descrição, atributos, palavras-chave e nota e texto das avaliações; datas das avaliações, proporção e plano das fotos não contam |
| Plano das fotos | o 1º prompt é da capa (`cover`); os outros 3 são da 2ª, 3ª e 4ª fotos (`existing`) ou, se o anúncio tem menos fotos, fotos novas a partir da capa (`new`, `imageUrl` da capa) |
| Fim fixo do prompt | todo prompt termina com a proporção do anúncio (`image_ratio`, ou 1:1 quando não vem) e com o trecho fixo `KEEP_PRODUCT`: produto idêntico (forma, cor, tamanho, quantidade, sem itens a mais) e sem texto, selo, logo ou marca d'água |
| Instrução ao modelo | sem marca de terceiros nem termos que não descrevem o produto nos títulos; só as palavras-chave sugeridas para o item; foto tratada como boa prática, não como regra da Shopee |

Numa chamada real com uma foto pública e dados inventados, o Gemini levou cerca de 15 s; a leitura da
Shopee soma 1 a 2 s. Um cache da leitura entre o diagnóstico e as sugestões ficou de fora por isso
(ganho pequeno, e o risco de mandar ao modelo um título ou foto que o lojista já corrigiu). Se a rota
ficar lenta na prática, o primeiro passo é uma leitura enxuta só com o que as sugestões usam; o
segundo, um cache curto em memória que só as sugestões leem.

## Onde está no código

| O quê | Arquivo |
| --- | --- |
| Rota | `src/modules/insights/interface/insights.controller.ts` |
| Caso de uso | `src/modules/insights/application/use-cases/diagnose-listing.use-case.ts` |
| Regras, tipos dos sinais e tabela de referência (`REFERENCE`) | `src/modules/insights/domain/listing-diagnosis.ts` (testes em `listing-diagnosis.spec.ts`) |
| Variações e estoque | `src/modules/insights/infra/sources/catalog.product-catalog.ts` |
| Vendas, impressões, cliques e ROAS | `PRODUCT_FIGURES` → `src/modules/profitability/domain/product-figures.ts` (`adsPerformance`), com a mesma atribuição do gasto: só campanhas de um item só |
| Leitura na Shopee, só `GET` | `src/modules/insights/infra/sources/shopee.listing-source.ts` |
| Sugestões: caso de uso | `src/modules/insights/application/use-cases/suggest-listing-improvements.use-case.ts` |
| Sugestões: instrução, filtro, conferência de números, plano das fotos e `KEEP_PRODUCT` | `src/modules/insights/domain/listing-suggestions.ts` (testes em `listing-suggestions.spec.ts`) |
| Sugestões: chamada ao Gemini com fotos por URL | `src/modules/insights/infra/gemini/gemini.suggestion-model.ts`; o envio HTTP é compartilhado com o chat em `gemini.interactions.ts` |
| e2e | `test/listing-diagnosis.e2e-spec.ts`, `test/listing-suggestions.e2e-spec.ts` |

Decisões e alternativas rejeitadas: [ADR-030](adrs/ADR-030-diagnostico-lido-na-shopee.md).
