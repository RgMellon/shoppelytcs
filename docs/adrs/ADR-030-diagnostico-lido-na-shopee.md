# ADR-030 - Diagnóstico do anúncio lido na Shopee, sem guardar

- **Status:** Aceito

## Contexto
O lojista quer saber se um anúncio está fora do padrão da Shopee e se a Shopee está limitando o
alcance dele. A resposta depende do status do anúncio (`item_status`, `deboost`) e da saúde da loja,
que só a Shopee sabe e que mudam sem aviso. O catálogo local só sincroniza itens `NORMAL`, então
exatamente o anúncio que mais precisa de diagnóstico (banido, em análise) pode não existir nele.

O diagnóstico divide a Shopee com os syncs e a oferta relâmpago: o mesmo token e o mesmo limite de
chamadas da loja ([ADR-016](ADR-016-um-ritmo-de-chamadas.md)).

## Decisão
- **Lido na hora, nada guardado.** `GET /insights/products/:itemId/diagnosis` chama a Shopee a cada
  pedido e não cria tabela. A fonte (`ShopeeListingSource`, em `insights/infra/sources`) só faz
  `GET`, sempre pelo `ShopeeShopGateway` e esperando o `SHOPEE_PACER`.
- **Quem diz se o item é da loja é a Shopee, não o catálogo.** A chamada usa a sessão da loja do
  usuário do JWT; para item de outra loja a Shopee responde `error_param` (ou lista vazia), e isso
  vira `404 product_not_found`. Assim um item nunca sincronizado é diagnosticado, e nenhum usuário vê
  item de outra loja.
- **Uma leitura principal e leituras secundárias.** O status do anúncio é a principal: tenta de novo
  como os syncs (1 s e 3 s), menos em `error_param`, que é resposta e não falha, e se não vier
  responde `502 shopee_request_failed`. As outras (saúde da loja e, nas próximas fatias, avaliações,
  atributos e palavras-chave) são tentadas uma vez: falhou, os sinais delas saem `not_enough_data` e
  o resto responde. Uma tela que pode esperar não deve ocupar o pacer que os syncs usam.
- **A resposta é uma lista de sinais, não um texto.** Cada sinal é
  `{ pillar, code, status, source, value, reference }`, ordenado `problem`, `attention`,
  `not_enough_data`, `ok`. `source` separa regra da Shopee (`shopee`) de valor de referência nosso
  (`reference`), para o front nunca mostrar uma referência como regra. As regras que decidem o
  `status` são funções puras em `insights/domain/listing-diagnosis.ts`.
- **O que o lojista fez não é bloqueio.** `UNLIST` e `SELLER_DELETE` saem como `attention`, como
  `REVIEWING`; só `BANNED`, `SHOPEE_DELETE` e `deboost` verdadeiro são `problem`. Status desconhecido
  sai `attention` com o valor recebido, e o `value` leva todos os campos que a Shopee devolver.
- **O nome vem da Shopee; o catálogo só dá as variações.** O `name` é o `item_name` da
  `get_item_base_info`, a mesma leitura principal que dá fotos, vídeo e atributos. O
  `PRODUCT_CATALOG` entra só para o estoque das variações, e o `PRODUCT_FIGURES` para vendas,
  impressões, cliques e ROAS. Produto fora do catálogo deixa `stock` e os sinais de mercado como
  `not_enough_data` em vez de impedir o diagnóstico.

Rejeitado: conferir o dono pelo catálogo local, que daria 404 justamente para item banido ou em
análise, nunca sincronizado.

Rejeitado: guardar o diagnóstico ou rodar a loja inteira em job; o lojista escolhe um produto e
quer o estado de agora, e um scan disputaria o limite da Shopee com os syncs.

Rejeitado: um texto único escrito pela IA; o front não conseguiria ordenar, filtrar nem marcar o que
é regra da Shopee.

## Consequências
- Cada diagnóstico gasta 7 chamadas na Shopee e espera o pacer em cada uma; o throttle do insights
  (10 por minuto) limita o abuso.
- Sem histórico: comparar antes e depois de aplicar as sugestões (a v2) vai pedir uma decisão nova
  sobre o que guardar.
- Um campo novo que a Shopee passe a mandar no status do anúncio chega ao front sem mudança de
  código, dentro do `value`.
- O contrato dos sinais é consumido pelo front: mudar `pillar`, `status` ou `source` é quebra.
- Detalhes da rota, do fluxo e da tabela de sinais: [diagnostico-do-anuncio.md](../diagnostico-do-anuncio.md).
