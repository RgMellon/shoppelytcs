# Prompt para o front: tela "Cadastrar produto novo"

As rotas descritas aqui estão em [fluxos/api-contrato.md](fluxos/api-contrato.md#profitability) e
[fluxos/api-contrato.md](fluxos/api-contrato.md#insights), que são a fonte da verdade de tipos e
erros. A decisão está em [adrs/ADR-033-rascunho-de-produto-novo.md](adrs/ADR-033-rascunho-de-produto-novo.md).

---

Crie a tela "Cadastrar produto novo" no Shopee Insights, com o visual e os componentes que o app já
tem. O lojista descreve o produto, informa preço e custo e sai com título, descrição, roteiro de
fotos e a conta que mostra a partir de que ROAS o Ads dá prejuízo. Nada é gravado: a tela só ajuda a
preencher o cadastro na Shopee.

## O que o lojista informa

| Campo | Exemplo | Obrigatório | Vai para |
| --- | --- | --- | --- |
| Descrição curta do produto | "suporte de celular dobrável de alumínio para mesa, com ajuste de ângulo" | sim, de 10 a 1000 caracteres | rascunho (IA) |
| Preço de venda | 49,90 | sim | simulação |
| Custo do produto | 12,00 | sim | simulação |
| Embalagem | 1,50 | não (padrão 0) | simulação |
| Margem alvo | 20 | não (padrão 20, de 0 a 90) | simulação |

Preço, custo e embalagem aceitam até 2 casas decimais e no máximo 100000.

## Duas chamadas em paralelo

```mermaid
sequenceDiagram
    participant L as Lojista
    participant F as Front
    participant P as profitability
    participant I as insights
    participant G as Gemini
    L->>F: preço, custo, embalagem
    F->>P: GET /profitability/simulation
    P-->>F: taxa, lucro, ROAS de equilíbrio, preço mínimo, ROAS alvo
    L->>F: descrição e "Gerar rascunho"
    F->>I: POST /insights/new-listing-draft
    I->>G: só a descrição
    G-->>I: títulos, descrição, prompts
    I-->>F: rascunho conferido, checklist
```

1. **Simulação:** chame quando o lojista preencher preço e custo, e de novo a cada mudança (espere uns
   400 ms depois da última tecla). É instantânea e não usa IA.
2. **Rascunho:** só quando o lojista clicar em "Gerar rascunho". Leva cerca de 15 s: mostre um
   carregamento e desabilite o botão enquanto a chamada roda.

As duas são independentes: a simulação aparece mesmo se o rascunho falhar, e o contrário também.

## Simulação

`GET /profitability/simulation?price=49.9&unitCost=12&packagingCost=1.5&targetMarginPct=20`

```ts
interface Simulation {
  price: number; fee: number; unitCost: number; packagingCost: number;
  profitPerSale: number;
  marginPct: number | null;       // 0.31 = 31%
  sellsAtLoss: boolean;
  breakEvenRoas: number | null;   // abaixo disso o Ads dá prejuízo
  minPrice: number | null;        // menor preço que chega à margem alvo
  targetMarginPct: number;
  targetRoas: number | null;      // ROAS para sobrar a margem alvo depois do Ads
}
```

O que mostrar:

- **Lucro por venda** e **margem**, com a taxa da Shopee descontada.
- **ROAS de equilíbrio** em destaque: "No Ads, abaixo de **X** você tem prejuízo".
- **ROAS alvo**: "Para sobrar **20%** depois do Ads, mire em **Y**".
- **Preço mínimo**: "O menor preço que dá **20%** de margem é **R$ Z**".
- `sellsAtLoss: true`: aviso vermelho, "Com esse preço você perde dinheiro em cada venda". Os dois ROAS
  vêm `null`: não mostre número nem "0".
- `targetRoas: null` com `sellsAtLoss: false`: "A margem sem Ads já não chega à meta; o Ads vai
  deixar a margem abaixo dela". Mostre só o ROAS de equilíbrio.
- `minPrice: null`: "Nenhum preço chega a essa margem com esse custo".

Erro `400 validation`: campo ausente ou fora do limite. Mostre o erro no campo, sem chamar de novo.

## Rascunho

`POST /insights/new-listing-draft` com `{ "description": "..." }`.

```ts
interface Draft {
  titles: string[];               // de 1 a 3
  description: string;
  keywordSource: "model";
  imagePrompts: { slot: "cover" | "second" | "third" | "fourth" | "fifth"; prompt: string }[]; // 5, nessa ordem
  checklist: { id: "photos" | "video" | "title" | "attributes" | "description"; text: string; source: "reference" }[];
  unverified: string[];           // números do texto que o lojista não escreveu
}
```

O que mostrar:

- **Títulos:** cada um com botão "Copiar". Aviso fixo abaixo: "Palavras-chave estimadas, não vêm da
  Shopee."
- **Descrição:** com "Copiar".
- **Fotos:** cinco cartões na ordem de `slot` (capa, 2ª, 3ª, 4ª, 5ª), cada um com o `prompt` e o
  botão "Copiar prompt". Explique: "Cole o prompt no ChatGPT, Gemini ou outro gerador e anexe a sua
  foto do produto". O prompt já pede para manter o produto idêntico.
- **Checklist:** `text` de cada item, marcável à mão. Todos têm `source: "reference"`: são boas
  práticas, não regra da Shopee.
- `unverified` não vazio: aviso amarelo, "Confira estes números, não estavam na sua descrição: ...".

Erros: `400 validation` (descrição fora de 10 a 1000 caracteres), `429` (limite de 5 por minuto: mostre
quanto esperar usando `Retry-After`), `502 model_unavailable` (botão "Tentar de novo") e
`503 model_not_configured`.

## O que fica de fora

Envio de foto, busca de concorrentes e preços do marketplace, publicação do produto na Shopee e
guardar o rascunho. A tela não grava nada.
