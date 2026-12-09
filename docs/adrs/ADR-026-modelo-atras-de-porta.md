# ADR-026 - O modelo de linguagem fica atrás de uma porta

- **Status:** Aceito

## Contexto
O provedor do modelo pode mudar, e o que ele escreve não pode ser a fonte de nenhum número.

## Decisão
Porta `ChatModel` em `insights/domain`, adaptador Gemini em `infra` com `fetch` direto na Interactions
API e `store: false`. O modelo só escolhe ferramentas de leitura, sem informar usuário ou produto, e
todo número do texto é conferido contra os resultados. Rejeitado: SDK `@google/genai`, uma dependência
nova para um endpoint.

## Consequências
Sem `store`, cada chamada reenvia os passos anteriores. Mudanças na API do Gemini são mantidas à mão.
`GEMINI_API_KEY` e `GEMINI_MODEL` são opcionais no boot.
