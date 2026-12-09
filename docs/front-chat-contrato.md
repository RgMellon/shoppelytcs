# Prompt para o front: chat de um produto

**Situação:** a rota **existe** na API. Este é o contrato como foi construído.

---

Crie um chat sobre um produto no Shopee Insights. O lojista faz perguntas em sequência sobre vendas,
ads, lucro, margem, sobra por venda e preços, e pede opinião para decidir (por exemplo: "então
aumento o ads ou paro?"). Siga o visual e os componentes que o app já tem.

## Onde fica

Na tela do produto, um botão "Perguntar sobre este produto" abre o chat. Cada conversa é sobre um
produto só: ao trocar de produto, comece uma conversa nova.

## Chamada

`POST /insights/products/{itemId}/questions`, com `Authorization: Bearer <token>`.

```json
{
  "question": "isso me deu lucro ou prejuízo?",
  "history": [
    {
      "question": "quanto gastei de ads nos últimos 7 dias?",
      "answer": "Você gastou R$ 50,00 em ads neste produto..."
    }
  ],
  "from": "2026-12-01",
  "to": "2026-12-07"
}
```

| Campo | Regra |
| --- | --- |
| `question` | obrigatório, até 500 caracteres |
| `history` | opcional; as trocas anteriores, da mais antiga para a mais nova; no máximo 10; cada `answer` com até 4000 caracteres |
| `from`, `to` | opcionais, `AAAA-MM-DD`; vão os dois ou nenhum; `to` até ontem; até 90 dias, contando as duas pontas |

Resposta `200` (valores inventados):

```json
{
  "answer": "Deu lucro: R$ 40,00...\n\nPeríodo: 01/12 a 07/12.",
  "periods": [{ "from": "2026-12-01", "to": "2026-12-07" }],
  "complete": true,
  "catalogSyncedAt": "2026-12-08T12:00:00.000Z",
  "figures": []
}
```

| Campo | O que fazer |
| --- | --- |
| `answer` | mostrar como a mensagem do assistente, preservando as quebras de linha; já traz o período e os avisos no fim |
| `periods` | os períodos usados; pode haver mais de um numa comparação |
| `complete` | quando `false`, destacar a mensagem como "dados incompletos" |
| `catalogSyncedAt` | data dos preços e do estoque; pode ser mostrada discretamente |
| `figures` | os números que a API usou, no formato abaixo; opcional mostrar |

O texto de `answer` termina, quando for o caso, com estas linhas, nesta ordem: o período (`Período:` ou
`Períodos:`), o aviso de dados incompletos, a ressalva do ads e a data do catálogo. `periods` vem
vazio quando a resposta só usa o preço atual. `answer` é texto simples, mas pode trazer listas com
`-`.

## `figures`

Uma lista, na ordem em que a API consultou os dados. A mesma ferramenta pode aparecer mais de uma vez,
com períodos diferentes.

```json
{ "tool": "sales_and_profit", "from": "2026-12-01", "to": "2026-12-07", "data": {} }
```

- `tool`: `sales_and_profit`, `unit_margin`, `ads_performance` ou `selling_prices`.
- `from`, `to`: o período dessa consulta; `null` em `unit_margin`.
- Em `data`, **todo número é texto já formatado** (`"R$ 1.234,50"`, `"-R$ 5,00"`, `"21,0%"`,
  `"3,95"`, `"20"`). Mostre como veio; não converta nem calcule. Valor que não dá para calcular é
  `null`.
- Todo `data` tem `complete` (boolean) e `missing` (lista de frases em português dizendo o que falta).
- `name` é o nome da variação e pode ser `null` (produto sem variações).

### `sales_and_profit`

```json
{
  "complete": true,
  "missing": [],
  "variants": [
    {
      "name": "Azul",
      "feeTiers": ["20% + R$ 4,50"],
      "units": "3",
      "revenue": "R$ 150,00",
      "shopeeFee": "R$ 43,50",
      "productionCost": "R$ 22,50",
      "ads": "R$ 30,00",
      "profit": "R$ 54,00",
      "margin": "36,0%"
    }
  ],
  "total": {
    "units": "3",
    "revenue": "R$ 150,00",
    "shopeeFee": "R$ 43,50",
    "productionCost": "R$ 22,50",
    "ads": "R$ 30,00",
    "profit": "R$ 54,00",
    "margin": "36,0%"
  },
  "adsSplit": "estimativa: o ads do produto foi rateado entre as variações pelas unidades vendidas",
  "adsWithoutSales": false,
  "shopAds": "R$ 65,00",
  "productAds": "R$ 30,00"
}
```

`ads` por variação é estimativa: ao mostrar numa tabela, rotule como tal. `adsWithoutSales: true`
quer dizer que houve gasto sem nenhuma venda; nesse caso o ads aparece só no total.

### `unit_margin`

```json
{
  "complete": true,
  "missing": [],
  "variants": [
    {
      "name": "Azul",
      "currentPrice": "R$ 50,00",
      "fullPrice": "R$ 60,00",
      "shopeeFee": "R$ 14,50",
      "unitCost": "R$ 7,50",
      "leftPerSaleBeforeAds": "R$ 28,00",
      "stock": "5"
    }
  ]
}
```

### `ads_performance`

```json
{
  "complete": true,
  "missing": [],
  "expense": "R$ 80,00",
  "directOrders": "2",
  "directSales": "R$ 160,00",
  "roas": "2,00",
  "breakEvenRoas": "1,79",
  "costPerDirectOrder": "R$ 40,00",
  "salesNeededWithoutAds": "8",
  "days": [
    { "date": "05/12", "expense": "R$ 80,00", "directOrders": "2", "directSales": "R$ 160,00" }
  ],
  "stock": [{ "name": "Azul", "stock": "5" }]
}
```

`days` só traz os dias com registro de ads.

### `selling_prices`

```json
{
  "complete": true,
  "missing": [],
  "variants": [
    {
      "name": "Azul",
      "prices": [
        { "price": "R$ 40,00", "fullPrice": "R$ 60,00", "promotion": "flash_sale", "units": "3" },
        { "price": "R$ 45,00", "fullPrice": "R$ 60,00", "promotion": "sem promoção", "units": "1" }
      ]
    }
  ]
}
```

`promotion` é o código que a Shopee manda (por exemplo `flash_sale`) ou `"sem promoção"`. Só aparecem
as variações que venderam no período.

## Conversa

- A API **não guarda nada**. O front mantém as mensagens em memória e envia as anteriores em
  `history`.
- Envie só as 10 trocas mais recentes. Se uma `answer` passar de 4000 caracteres, corte antes de
  enviar.
- Só entram em `history` as perguntas que receberam resposta `200`.
- Ao recarregar a página, a conversa some. Isso é esperado nesta versão; avise na tela.
- Um botão "Nova conversa" limpa o histórico.

## Período

- Um seletor com **7, 30 e 90 dias** (padrão 7), terminando ontem no fuso de São Paulo. Ele
  preenche `from` e `to`.
- Se o lojista escrever um período na pergunta ("e nos últimos 30 dias?"), a API usa o que foi
  escrito. Mostre sempre o que veio em `periods`, e não o do seletor.

## Estados da tela

- **Vazio:** sugestões clicáveis, como "Quanto gastei de ads?", "Tive lucro ou prejuízo?",
  "Quanto sobra por venda?" e "Vale a pena manter o ads?".
- **Esperando:** indicador de digitação. A resposta leva alguns segundos e vem inteira, sem
  streaming. Bloqueie o envio até ela chegar.
- **Erro:** mostrar o aviso na conversa, manter o texto digitado e oferecer "Tentar de novo". Nunca
  reenviar sozinho: cada tentativa tem custo.

| Status | `code` | Mensagem sugerida |
| --- | --- | --- |
| 400 | `invalid_period` nas regras de data; sem `code` nos demais campos | "Confira a pergunta e o período." |
| 401 | - | mesmo tratamento de sessão expirada do resto do app |
| 404 | `product_not_found` | "Produto não encontrado." |
| 429 | - | "Muitas perguntas seguidas. Espere um minuto." (limite de 10 por minuto) |
| 502 | `unverified_answer` | "Não consegui conferir os números dessa resposta. Tente perguntar de outro jeito." |
| 502 | `model_unavailable` | "O assistente não respondeu. Tente de novo." |
| 503 | `model_not_configured` | "O assistente não está configurado." |

## Fora desta versão

Conversa salva, perguntas sobre a loja inteira, simulação de preço ("e se eu vender a R$ 50?") e
alertas automáticos. A tela não deve prometer nada disso.
