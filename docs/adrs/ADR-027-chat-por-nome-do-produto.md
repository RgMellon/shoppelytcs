# ADR-027 - A conversa acha o produto pelo nome

- **Status:** Aceito

## Contexto
A ADR-025 prende a conversa a um `itemId` na URL, e o front precisa conhecê-lo. Um chat na home tem de
aceitar "como está a saboneteira xpto?" sem o front saber qual produto é.

## Decisão
Rota nova `POST /insights/questions`, com `itemId` opcional no corpo. A rota da ADR-025 continua como
está, com o produto fixo. Sem `itemId`, o modelo ganha a ferramenta `find_product(name)`: a busca por
nome roda em `insights/domain`, sobre os produtos ativos do usuário, que chegam por uma porta
(`ProductCatalog`) com adaptador sobre `ReadCatalogUseCase` (ADR-023). O modelo informa só texto, nunca o
id. Com um produto achado, a conversa segue; com dois ou mais, ou nenhum, a API responde
`choose_product` na hora, sem chamar o modelo de novo, e o front reenvia a pergunta com o `itemId` do
candidato. Cada pergunta acha o produto de novo, pelo nome, inclusive as de continuação (o nome vem do
`history`), e cada item de `figures` leva o produto. As duas rotas dividem um só limite por usuário.
Rejeitado: o modelo perguntar "qual deles?" em texto, porque o front não teria o que clicar e o modelo
poderia citar produtos que não existem.

## Consequências
Sem `itemId`, cada pergunta gasta uma chamada a mais ao modelo, e o teto sobe de 5 para 6 só nessa rota.
A resposta ganha `type` (`answer` ou `choose_product`) e `product`, e `figures` ganha `product`; a rota
antiga recebe esses campos novos e o front atual os ignora. Mudar o retorno de `ReadCatalogUseCase` muda
`insights`.
