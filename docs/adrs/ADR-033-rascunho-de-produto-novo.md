# ADR-033 - Rascunho de produto novo: a conta é do profitability, o texto é do insights

- **Status:** Aceito

## Contexto
Ao cadastrar um produto novo o lojista precisa de duas coisas: saber a partir de que ROAS o Ads dá
prejuízo e ter título, descrição e prompts de imagem. Nenhuma das duas existia antes da primeira
venda: o ROAS de equilíbrio só saía de vendas reais e as sugestões de IA só de um anúncio no ar.

## Decisão
Duas rotas sem estado, uma em cada módulo, sem tabela e sem chamada à Shopee.

- `GET /profitability/simulation` (módulo `profitability`): preço, custo e embalagem viram taxa, lucro
  por venda, ROAS de equilíbrio, preço mínimo para a margem alvo e ROAS alvo. O `profitability` é o
  dono da conta de unidade (taxa, margem, ROAS de equilíbrio). A simulação reaproveita
  `unitFeeCents` e `breakEven`, sem fórmula própria, e um teste garante o mesmo número do
  `productProfit` para uma venda. Qualquer outro módulo que precise de "esse preço dá prejuízo?"
  (a oferta relâmpago é o candidato) chama o use case do `profitability` por uma porta e nunca copia
  a conta.
- `POST /insights/new-listing-draft` (módulo `insights`): a descrição do produto vira até 3 títulos,
  a descrição do anúncio, 5 prompts de imagem por posição e um checklist fixo. O modelo só recebe a
  descrição. O `insights` não conhece preço nem custo.
- O front chama as duas em paralelo: a simulação é instantânea e a IA leva cerca de 15 s.
- Freio do Gemini: a rota do rascunho aceita 5 chamadas por minuto por usuário, contra 10 nas outras
  rotas do `insights`. Cada chamada custa dinheiro e o modelo leva cerca de 15 s. O limite da rota
  é próprio e não soma com o das outras.
- As palavras-chave dos títulos saem do conhecimento do modelo (`keywordSource: "model"`). A
  `ads/get_recommended_keyword_list` exige `item_id` e não achamos outra forma na documentação.

Rejeitado: um módulo novo de lançamento. Sem entidade e sem banco ele seria só um orquestrador que
depende de `profitability` e de `insights`, e duplicaria o adaptador do Gemini. Rejeitado também:
colocar a conta no `insights`, que passaria a depender de uma regra que muda por outro motivo.
Rejeitado: o conhecimento de concorrentes (preço, vendas) por raspagem do site, por violar os termos
da Shopee e arriscar a conta da loja.

## Consequências
Mudar a tabela de taxa ou o `breakEven` muda a simulação junto com o lucro real, no mesmo lugar. O
rascunho não é gravado: o front guarda o que quiser. Se a v2 ganhar rascunho salvo e publicação por
`add_item`, o módulo de lançamento passa a se justificar e os dois use cases já estarão separados.
