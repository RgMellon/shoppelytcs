# Prompt para o front: tela de ofertas relâmpago

As rotas descritas aqui estão em [fluxos/api-contrato.md](fluxos/api-contrato.md#flash-sales), que é a
fonte da verdade de tipos e erros. As regras completas estão em
[fluxos/flash-sale-fluxo.md](fluxos/flash-sale-fluxo.md).

---

Crie a tela "Ofertas relâmpago" no Shopee Insights, com o visual e os componentes que o app já tem.
O lojista precisa entender, sem perguntar a ninguém, o que o sistema vai fazer na loja dele.

## O que a tela mostra, de cima para baixo

1. **Como funciona** (bloco de explicação, abaixo).
2. **Repetição automática:** um interruptor, com o estado de `automation.enabled`.
3. **Resumo do próximo passo:** uma frase, conforme a tabela "Estado da tela".
4. **Oferta de hoje:** horário e itens de `current`.
5. **Última execução:** `lastRun`, com os itens recusados.
6. **Botão "Criar a oferta de amanhã agora".**

## Bloco "Como funciona"

Aberto na primeira visita; depois fica recolhido, com o título sempre à vista. Textos:

**Título:** Sua oferta relâmpago, todos os dias, sem cadastrar à mão

**Passos:**
1. Você deixa a oferta do jeito que quer na Shopee.
2. Ligue a repetição automática aqui.
3. Todo dia, às 10h, criamos a oferta de **amanhã** igual à mais recente da sua loja. Se algo falhar,
   tentamos de novo às 14h e às 18h.

**Quer mudar alguma coisa?** Mude direto na Shopee, na oferta mais recente. Preço, estoque e produtos
passam sozinhos para os próximos dias.

**Bom saber:**
- Se a oferta de amanhã já existe, não mexemos nela, e ela vira a base dos dias seguintes.
- Produto novo só entra se você colocá-lo na oferta, na Shopee.
- O estoque repetido é o que você reservou, mesmo que parte já tenha sido vendida.
- Se a de amanhã já foi criada, altere **ela**; mudar só a de hoje não passa adiante.
- Promoção especial de um dia também se repete. Volte o preço na oferta seguinte.
- Se você desativar a oferta mais recente, paramos de criar.
- Se você apagar uma oferta que criamos, não criamos de novo sozinhos.
- Desligar a repetição não apaga a oferta que já foi criada.
- Não conferimos se o preço dá lucro: repetimos o que está na Shopee.

## Interruptor

`PUT /flash-sales/automation` com `{ "enabled": true | false }`.

Ao **ligar**, confirme antes: "Vamos criar ofertas na sua loja todos os dias, copiando os preços da
mais recente. Confira se eles estão certos." Ao desligar, não precisa de confirmação.

## Botão "Criar a oferta de amanhã agora"

`POST /flash-sales/repeat`. Confirme antes, mostrando que os itens e preços da oferta mais recente
serão publicados para amanhã. Desabilite enquanto a chamada roda. Funciona com a automação desligada.

O `200` não significa que a oferta foi criada: decida por `status`.

| `status` | Mensagem |
| --- | --- |
| `created` | "Oferta de {dia} criada com {sentCount} itens." Se houver `rejected`, liste-os |
| `already_exists` | "Já existe uma oferta em {dia}. Não mexemos nela." |
| `no_source` | "Não encontramos uma oferta ativa para copiar. Crie ou ative uma na Shopee e tente de novo." |
| `failed` com `no_item_accepted` | "A Shopee recusou todos os itens." Liste os motivos de `rejected` |
| `failed` com `no_slot` | "A Shopee não tem horário disponível para amanhã." |
| `failed` com outro código | "Não conseguimos criar a oferta. Tente de novo em alguns minutos." |

`sentCount` conta variações, não produtos.

## Estado da tela

| Situação | Frase |
| --- | --- |
| automação desligada, sem `next` | "A repetição está desligada. Amanhã ainda não tem oferta." |
| automação desligada, com `next` | "Próxima oferta agendada para {dia}." |
| automação ligada, com `next` | "Próxima oferta agendada para {dia}. Nada a fazer." |
| automação ligada, sem `next` | "Vamos criar a oferta de amanhã na próxima rodada (10h, 14h ou 18h)." |
| `lastRun.status` é `failed` ou `no_source` | destaque o aviso com a mensagem da tabela acima |
| `current` é `null` | "Nenhuma oferta no ar agora." |

## Oferta de hoje

Agrupe `current.offers` por `itemId`. Mostre a miniatura (`itemImage`, com um espaço reservado quando
for `null`), `itemName` e, em cada variação, `name`, preço
(`price`, em reais), estoque reservado (`stock`) e limite por compra (`purchaseLimit`; `0` é "sem
limite"). A tela é só de leitura: não há edição de preço.

## Erros

| Resposta | O que fazer |
| --- | --- |
| `403` `shopee_not_connected` ou `shopee_reconnect_required` | levar a conectar ou reconectar a loja |
| `409` `sync_already_running` | "Já estamos criando essa oferta. Aguarde." |
| `502` | "A Shopee não respondeu. Tente de novo." e recarregar a tela |

## Pronto quando

- dá para ler a oferta de hoje com produtos e preços;
- ligar e desligar persiste após recarregar a página;
- o botão mostra a mensagem certa para cada `status`;
- quem entra pela primeira vez vê a explicação aberta.
