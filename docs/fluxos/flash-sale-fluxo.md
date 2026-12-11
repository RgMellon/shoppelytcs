# Oferta relâmpago: como funciona

O shopeelytics repete, para o dia seguinte, a oferta relâmpago da loja que está na Shopee. Ele não
guarda um modelo próprio: **o que vale é sempre o que está na Shopee**.

Rotas, tipos e erros em [api-contrato.md](api-contrato.md#flash-sales).

## O caminho

```mermaid
sequenceDiagram
    participant L as Lojista ou relógio
    participant F as flash.sale
    participant S as Shopee
    participant B as Banco
    L->>F: repetir (botão ou 10h, 14h, 18h)
    F->>B: abre uma execução para amanhã
    F->>S: lista as ofertas da loja
    F->>S: lê os itens da oferta de origem
    F->>S: cria a oferta no horário de amanhã
    F->>B: anota o id criado
    F->>S: adiciona os itens (já ficam publicados)
    F->>B: grava o resultado e os recusados
```

## A decisão

```mermaid
flowchart TD
    A["Execução para amanhã"] --> B{"o job já criou<br/>a de amanhã antes?"}
    B -- sim --> Z["não faz nada"]
    B -- não --> C{"já existe oferta<br/>amanhã?"}
    C -- sim --> D["already_exists"]
    C -- não --> E{"a oferta mais recente<br/>está ativa e tem itens?"}
    E -- não --> F["no_source"]
    E -- sim --> G["cria e adiciona os itens"]
    G --> H{"algum item aceito?"}
    H -- sim --> I["created"]
    H -- não --> J["apaga a oferta vazia: failed"]
```

A primeira pergunta vale só para o job. Pelo botão, uma oferta apagada pode ser criada de novo.

## Regras

| Tema | Regra |
| --- | --- |
| Quando roda | todos os dias às 10h, 14h e 18h de Brasília, só para quem ligou a automação |
| Dia criado | sempre o seguinte. O horário de hoje já começou, e a Shopee só cria em horário futuro |
| Origem | a oferta mais recente da loja que começa antes de amanhã, feita pelo sistema ou à mão |
| O que copia | itens e variações ativos, com o mesmo preço promocional, estoque reservado e limite de compra |
| Estoque | o número cadastrado na oferta, não o que sobrou das vendas |
| Mudança de preço ou estoque | feita na Shopee, passa para os dias seguintes |
| Item removido ou desativado na Shopee | não volta |
| Item recusado pela Shopee | os outros entram; o recusado é tentado de novo no dia seguinte, a menos que o lojista remova o produto |
| Item sem preço ou sem estoque | fica de fora e aparece nos recusados |
| Amanhã já tem oferta, mesmo feita à mão | não é sobrescrita; ela vira a base dos dias seguintes |
| Produto novo na loja | só entra se estiver na oferta mais recente; cadastrá-lo na loja não basta |
| Oferta mais recente desativada | nada é criado, até haver uma oferta ativa mais nova |
| Oferta criada pelo job e apagada pelo lojista | o job não recria |
| Automação desligada | o job não escreve nada; o botão continua funcionando e a oferta já criada fica |

## Cuidados para o lojista

- **Altere sempre a oferta mais recente.** Se a de amanhã já foi criada, mudar só a de hoje não tem
  efeito nos dias seguintes.
- **Uma promoção especial de um dia se repete.** Volte o preço na oferta seguinte.
- **Não há prazo de validade para a origem.** Depois de semanas sem oferta, a última é copiada com os
  preços daquela época.
- **O sistema não confere custo.** Um preço com prejuízo é repetido como está.

## Quando dá errado

| Situação | O que acontece |
| --- | --- |
| Shopee fora do ar ou erro | execução `failed` com o código; nova tentativa às 14h e 18h |
| Autorização da loja vencida | nada é criado; sai no log |
| Shopee recusa o envio dos itens | a oferta vazia é apagada; se apagar também falhar, o id fica anotado para a próxima tentativa |
| Queda ou falta de resposta depois de criar e anotar o id | a execução seguinte confere e completa a mesma oferta |
| Queda entre criar e anotar o id | sobra uma oferta vazia, que a Shopee não lista; o dia pode ficar sem oferta e precisa de ajuste no Seller Center |

Toda falha sai no log do servidor com o usuário, o dia e o código, sem token nem URL:

```
Flash sale for 2026-01-02 not created for user <id>: no_source
```

Para ver em produção: `docker logs app-api-1 | grep "Flash sale"`.

## O que a Shopee faz (verificado em 2026-12-11)

| Comportamento | Consequência no código |
| --- | --- |
| A oferta nasce ativa e o item adicionado já fica publicado | não há passo de ativação |
| Oferta sem itens não aparece na lista | o id é anotado antes de adicionar os itens |
| Oferta apagada some da lista e libera o horário | o histórico de execuções impede o job de recriar |
| A leitura de itens traz também as variações fora da oferta, desativadas | só as ativas são copiadas |
| `add_shop_flash_sale_items` aceita parte e devolve `failed_items` | os recusados são gravados |

## Onde está no código

| Parte | Lugar |
| --- | --- |
| Regras de origem e cópia | `src/modules/flash.sale/domain/flash-sale.ts` |
| Execução | `src/modules/flash.sale/application/use-cases/repeat-flash-sale.use-case.ts` |
| Chamadas à Shopee | `src/modules/flash.sale/infra/shopee/` |
| Horários do job | `src/modules/flash.sale/infra/scheduling/` |
| Tabelas | `flash_sale_automations`, `flash_sale_runs` |

Fora desta versão: notificação, escolher produtos ou preços pelo sistema, aviso de prejuízo.
