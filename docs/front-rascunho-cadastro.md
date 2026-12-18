# Prompt para o front: tela "Cadastrar produto novo"

Este arquivo é tudo o que o front precisa para implementar a tela. Os tipos e erros completos estão em
[fluxos/api-contrato.md](fluxos/api-contrato.md) (seções Profitability e Insights), que é a fonte da
verdade; a decisão de arquitetura está na
[ADR-033](adrs/ADR-033-rascunho-de-produto-novo.md). Convenções gerais (Bearer, dinheiro em reais,
`null` não é zero, formatos de erro) estão em `fluxos/api-contrato.md#convenções`.

---

## O que construir

Uma tela nova, "Cadastrar produto novo", no Shopee Insights, com o visual e os componentes que o app
já tem. O lojista tem um produto novo e ainda não o cadastrou na Shopee. Ele:

1. descreve o produto em poucas linhas;
2. informa preço, custo e embalagem;
3. recebe, na hora, **a conta do prejuízo**: lucro por venda, a partir de que ROAS o Ads dá prejuízo
   e o menor preço que dá a margem que ele quer;
4. clica em "Gerar rascunho" e recebe títulos, descrição, um roteiro de 5 fotos com prompts para um
   gerador de imagem e um checklist de boas práticas.

Objetivo da tela: **rapidez no cadastro** (copiar e colar tudo na Shopee) e **lucro** (não anunciar a
um preço ou com um ROAS que dá prejuízo).

**A tela não grava nada**, não envia foto e não publica na Shopee. O lojista copia o resultado e cadastra
o produto na Shopee por conta própria. Não há loja conectada nem sync envolvidos: as duas rotas
funcionam mesmo sem loja conectada.

## Duas chamadas independentes

```mermaid
sequenceDiagram
    participant L as Lojista
    participant F as Front
    participant P as GET /profitability/simulation
    participant I as POST /insights/new-listing-draft
    L->>F: digita preço, custo, embalagem
    F->>P: depois de 400 ms sem digitar
    P-->>F: lucro, ROAS de equilíbrio, preço mínimo, ROAS alvo
    L->>F: escreve a descrição e clica em "Gerar rascunho"
    F->>I: só a descrição
    I-->>F: títulos, descrição, 5 prompts, checklist (cerca de 15 s)
```

| | Simulação | Rascunho |
|---|---|---|
| Quando chamar | a cada mudança de preço, custo, embalagem ou margem, com 400 ms de espera | só no clique em "Gerar rascunho" |
| Demora | instantânea | cerca de 15 s |
| Usa IA | não | sim (Gemini) |
| Limite | nenhum especial | **5 por minuto** por conta |
| Recebe | preço, custo, embalagem, margem alvo | **só a descrição** |

Elas não dependem uma da outra: mostre a simulação mesmo se o rascunho falhar, e o contrário. O
preço e o custo **nunca** vão para o rascunho.

## Ordem sugerida de implementação

1. Formulário com os campos e a validação local (tabela abaixo).
2. Chamada da simulação com a espera de 400 ms e o painel de resultado, com todos os estados.
3. Campo de descrição e o botão "Gerar rascunho", com carregamento e erros.
4. Painel do rascunho: títulos, descrição, cinco cartões de foto e o checklist, com os botões "Copiar".
5. Estados vazios, de erro e de carregamento de cada painel.

## Campos

| Campo | Rótulo sugerido | Obrigatório | Regra | Padrão |
| --- | --- | --- | --- | --- |
| `description` | "Descreva o produto" | sim, para o rascunho | de 10 a 1000 caracteres, depois de cortar os espaços; mostre o contador | |
| `price` | "Preço de venda (R$)" | sim | maior que 0, até 100000, no máximo 2 casas | |
| `unitCost` | "Custo do produto (R$)" | sim | de 0 a 100000, no máximo 2 casas | |
| `packagingCost` | "Embalagem (R$)" | não | de 0 a 100000, no máximo 2 casas | 0 |
| `targetMarginPct` | "Margem que você quer (%)" | não | de 0 a 90, no máximo 2 casas | 20 |

Valide no front para nem chamar a API com valor fora da regra, mas trate o `400` também (abaixo).
Aceite vírgula na digitação ("49,90") e envie com ponto.

## Simulação

`GET /profitability/simulation?price=49.9&unitCost=12&packagingCost=1.5&targetMarginPct=20`

Só chame quando `price` e `unitCost` estiverem válidos. Header `Authorization: Bearer <accessToken>`.

```ts
interface Simulation {
  price: number;
  fee: number;                  // taxa da Shopee sobre uma venda a esse preço
  unitCost: number;
  packagingCost: number;
  profitPerSale: number;        // preço - taxa - custo - embalagem; pode ser negativo
  marginPct: number | null;     // fração: 0.4393 = 43,93%
  sellsAtLoss: boolean;         // true quando profitPerSale <= 0
  breakEvenRoas: number | null; // abaixo disso o Ads dá prejuízo
  minPrice: number | null;      // menor preço que dá a margem alvo
  targetMarginPct: number;      // em pontos percentuais: 20 = 20%
  targetRoas: number | null;    // ROAS para sobrar a margem alvo depois do Ads
}
```

Atenção: `marginPct` é **fração** (0.4393), e `targetMarginPct` vem em **pontos** (20). Multiplique a
primeira por 100 para exibir; a segunda já está em %.

### Exemplo 1: preço bom

`GET /profitability/simulation?price=49.9&unitCost=12&packagingCost=1.5`

```json
{
  "price": 49.9, "fee": 14.48, "unitCost": 12, "packagingCost": 1.5,
  "profitPerSale": 21.92, "marginPct": 0.4393, "sellsAtLoss": false,
  "breakEvenRoas": 2.2765, "minPrice": 30, "targetMarginPct": 20, "targetRoas": 4.1792
}
```

Leitura: lucro de R$ 21,92 por venda (43,9%); no Ads, abaixo de ROAS 2,28 há prejuízo; para sobrar
20% depois do Ads, mire em 4,18; o menor preço com 20% de margem seria R$ 30,00.

### Exemplo 2: preço dá prejuízo

`GET /profitability/simulation?price=30&unitCost=25&packagingCost=2`

```json
{
  "price": 30, "fee": 10.5, "unitCost": 25, "packagingCost": 2,
  "profitPerSale": -7.5, "marginPct": -0.25, "sellsAtLoss": true,
  "breakEvenRoas": null, "minPrice": 52.5, "targetMarginPct": 20, "targetRoas": null
}
```

### Exemplo 3: margem alvo alta demais para anunciar

`GET /profitability/simulation?price=100&unitCost=30&packagingCost=5&targetMarginPct=40`

```json
{
  "price": 100, "fee": 34, "unitCost": 30, "packagingCost": 5,
  "profitPerSale": 31, "marginPct": 0.31, "sellsAtLoss": false,
  "breakEvenRoas": 3.2258, "minPrice": 119.57, "targetMarginPct": 40, "targetRoas": null
}
```

### Como exibir, por campo

| Situação | O que mostrar |
| --- | --- |
| sempre que houver resposta | **Lucro por venda** (`profitPerSale`), **margem** (`marginPct` × 100) e **taxa da Shopee** (`fee`) |
| `breakEvenRoas` com número | destaque: "No Ads, abaixo de ROAS **X** você tem prejuízo". Formate com 2 casas |
| `targetRoas` com número | "Para sobrar **{targetMarginPct}%** depois do Ads, mire em ROAS **Y**" |
| `sellsAtLoss` true | aviso vermelho: "Com esse preço você perde dinheiro em cada venda". Os dois ROAS vêm `null`: **não** mostre número nem "0" |
| `targetRoas` null e `sellsAtLoss` false | "Mesmo sem Ads a margem não chega a {targetMarginPct}%; anunciar vai deixá-la ainda menor". Mostre só o `breakEvenRoas` |
| `minPrice` com número | "O menor preço que dá **{targetMarginPct}%** de margem é **R$ Z**". Se for maior que o `price` digitado, destaque como sugestão de aumentar o preço |
| `minPrice` null | "Nenhum preço chega a essa margem com esse custo" |
| `minPrice` maior que 100000 | o campo preço não aceita esse valor: mostre "inviável" em vez de oferecer o número |

`null` nunca é zero. O ROAS é um multiplicador: `2.2765` significa vender R$ 2,28 para cada R$ 1,00
gasto em anúncio.

## Rascunho

`POST /insights/new-listing-draft` com `Authorization: Bearer <accessToken>`.

```json
{ "description": "suporte de celular dobrável de alumínio para mesa, com ajuste de ângulo" }
```

```ts
interface Draft {
  titles: string[];             // de 1 a 3
  description: string;          // texto do anúncio, pode ter várias linhas
  keywordSource: "model";       // sempre "model"
  imagePrompts: ImagePrompt[];  // sempre 5, nesta ordem
  checklist: ChecklistItem[];   // sempre 5, nesta ordem
  unverified: string[];         // pode ser vazio
}
interface ImagePrompt {
  slot: "cover" | "second" | "third" | "fourth" | "fifth";
  prompt: string;
}
interface ChecklistItem {
  id: "photos" | "video" | "title" | "attributes" | "description";
  text: string;
  source: "reference";
}
```

Exemplo de resposta (os textos do modelo variam a cada chamada):

```json
{
  "titles": [
    "Suporte de Celular Dobrável Alumínio Ajustável para Mesa",
    "Suporte Celular Mesa Ajuste de Ângulo"
  ],
  "description": "Suporte de celular dobrável, de alumínio, com ajuste de ângulo para mesa.",
  "keywordSource": "model",
  "imagePrompts": [
    {
      "slot": "cover",
      "prompt": "Suporte de celular de alumínio centralizado, fundo branco limpo, luz suave, sem texto. Proporção 1:1. Use a foto anexada do produto como referência da imagem. Mantenha o produto idêntico ao da foto: mesma forma, cor, tamanho e quantidade, sem acrescentar itens que não acompanham o produto. Não coloque texto, selo, logo nem marca d’água na imagem."
    },
    { "slot": "second", "prompt": "..." },
    { "slot": "third", "prompt": "..." },
    { "slot": "fourth", "prompt": "..." },
    { "slot": "fifth", "prompt": "..." }
  ],
  "checklist": [
    { "id": "photos", "text": "Use pelo menos 5 fotos, com a capa limpa e o produto em destaque.", "source": "reference" },
    { "id": "video", "text": "Publique 1 vídeo mostrando o produto.", "source": "reference" },
    { "id": "title", "text": "Coloque o termo de busca principal nos primeiros 45 caracteres do título.", "source": "reference" },
    { "id": "attributes", "text": "Preencha todos os atributos obrigatórios e pelo menos 50% dos opcionais.", "source": "reference" },
    { "id": "description", "text": "Escreva uma descrição clara e honesta, sem prometer o que o produto não faz.", "source": "reference" }
  ],
  "unverified": []
}
```

### Como exibir, por bloco

- **Títulos:** uma linha por título, cada uma com "Copiar". Texto fixo abaixo, sempre: "Palavras-chave
  estimadas, não vêm da Shopee." O primeiro título é o melhor palpite da IA, mas o lojista escolhe.
- **Descrição:** caixa com o texto e "Copiar". Preserve as quebras de linha.
- **Roteiro de fotos:** cinco cartões, na ordem do array, com estes rótulos por `slot`:

  | `slot` | Rótulo |
  | --- | --- |
  | `cover` | Foto 1: capa |
  | `second` | Foto 2: outro ângulo ou detalhe |
  | `third` | Foto 3: produto em uso |
  | `fourth` | Foto 4: tamanho ou o que acompanha |
  | `fifth` | Foto 5: variações ou combo |

  Cada cartão mostra o `prompt` e o botão "Copiar prompt". Explicação acima dos cartões: "Cole o
  prompt no ChatGPT, no Gemini ou em outro gerador de imagem e anexe a sua foto do produto. O prompt
  já pede para manter o produto idêntico à foto."
- **Checklist:** o `text` de cada item, com caixa de marcar (o estado é só da tela, não se grava).
  Título da seção: "Boas práticas para o anúncio ser bem mostrado". Todos os itens têm
  `source: "reference"`: são recomendações, não regras oficiais da Shopee. Escreva isso em uma linha
  de apoio.
- **`unverified` não vazio:** aviso amarelo acima da descrição: "Confira estes números, eles não
  estavam na sua descrição: {lista}". A descrição continua visível. Se vier vazio, não mostre nada.

Nenhum valor de `titles`, `description` ou `prompt` deve ser tratado como HTML: renderize como texto.

## Erros e estados

Formatos de erro estão em `fluxos/api-contrato.md#erros`. Para estas duas rotas:

| Rota | Status | O que é | O que a tela faz |
| --- | --- | --- | --- |
| as duas | `401` sem `code` | sessão vencida | apagar o token e ir para o login |
| as duas | `400` com `message` em lista | campo fora da regra | mostrar a mensagem no campo; não repetir a chamada |
| simulação | `200` | sucesso | atualizar o painel |
| rascunho | `200` | sucesso | mostrar o painel |
| rascunho | `429` sem `code` | passou de 5 por minuto | desabilitar o botão pelo tempo do header `Retry-After` (segundos) e mostrar "Aguarde {n} s para gerar de novo" |
| rascunho | `502` `model_unavailable` | a IA não respondeu ou a resposta veio incompleta | "Não consegui gerar o rascunho. Tente de novo", com botão |
| rascunho | `503` `model_not_configured` | a IA não está ligada na API | "A geração de rascunho não está disponível agora" |

Estados do painel da simulação: **vazio** (faltam preço ou custo: "Informe preço e custo para ver a
conta"), **carregando** (mantenha o resultado anterior esmaecido, sem piscar), **resultado** e
**erro de validação**. Estados do painel do rascunho: **vazio** (antes do clique), **carregando**
(botão desabilitado e texto "Gerando o rascunho, leva cerca de 15 segundos"), **resultado** e
**erro**. Mudar a descrição depois de gerar não apaga o rascunho; só o clique seguinte o troca.

## O que não fazer

- Não envie foto: esta etapa não recebe nem hospeda imagem.
- Não busque preços ou anúncios de concorrentes; a API não faz isso.
- Não envie `price`, `unitCost` nem `packagingCost` ao rascunho, só a `description`.
- Não grave o rascunho nem os campos em lugar nenhum além do estado da tela.
- Não chame a simulação sem `price` e `unitCost` válidos.
- Não trate o ROAS como porcentagem: é multiplicador, `3.2258` = 3,23x.

## Pronto quando

- Digitar preço e custo mostra a conta em até meio segundo depois de parar de digitar, e um preço que
  dá prejuízo mostra o aviso vermelho sem nenhum ROAS.
- Gerar o rascunho mostra 1 a 3 títulos, a descrição, 5 cartões de foto na ordem e 5 itens de
  checklist, cada um copiável.
- Um segundo clique antes de a primeira chamada acabar não dispara outra chamada.
- A sexta geração em um minuto mostra a espera, e a simulação continua funcionando enquanto isso.
- Todos os erros da tabela têm uma mensagem na tela.
