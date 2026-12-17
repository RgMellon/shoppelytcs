# Guia de integração do front

Ponto de partida para construir o front sobre a API do shopeelytics. Siga os módulos na ordem: cada
um depende do anterior.

## Antes de começar

| Arquivo | Para quê |
| --- | --- |
| [api-contrato.md](api-contrato.md) | fonte da verdade de rotas, tipos e erros; leia Convenções, Erros e Ordem de uso |

A API local responde em `http://localhost:3000` e aceita o front em `http://localhost:8080`.

## Ordem dos módulos

```mermaid
flowchart LR
    A["1. Auth e loja"] --> B["2. Catalog e custos"]
    B --> C["3. Orders"]
    C --> D["4. Ads"]
    D --> E["5. Profitability"]
    E --> F["6. Ofertas relâmpago"]
    F --> G["7. Insights"]
```

| Módulo | Ler | Entregar | Pronto quando |
| --- | --- | --- | --- |
| 1. Auth e loja | [auth-fluxo.md](auth-fluxo.md); no contrato: Auth e Conexão com a loja | cliente HTTP com Bearer e erros, cadastro, login, saída, rotas protegidas, conectar loja, página `/callback`, estado da conexão e reconexão | dá para cadastrar, entrar, conectar a loja e ver `connected: true`; um `401` sem `code` leva ao login |
| 2. Catalog e custos | [catalog-fluxo.md](catalog-fluxo.md); no contrato: Catalog | sync com carregamento e resultado, lista, detalhe, produtos sem custo, formulário de custo | o custo gravado reaparece e o produto sai dos pendentes |
| 3. Orders | [orders-fluxo.md](orders-fluxo.md); no contrato: Orders | sync, histórico de sync, resumo de vendas, lista com filtros, detalhe | o resumo muda com o período e avisa quando `complete` é `false` |
| 4. Ads | [ads-fluxo.md](ads-fluxo.md); no contrato: Ads | sync, histórico, resumo, campanhas, desempenho por dia, saldo e alertas | lista vazia de alertas só aparece como "tudo bem" com `complete` e `balanceChecked` verdadeiros |
| 5. Profitability | [profitability-fluxo.md](profitability-fluxo.md); no contrato: Profitability | resumo da loja, produtos por estado, detalhe por variação, alertas, exportar o relatório | `null` aparece como traço, nunca como zero |
| 6. Ofertas relâmpago | [flash-sale-fluxo.md](flash-sale-fluxo.md); no contrato: Flash sales; [tela](../front-ofertas-relampago.md) | tela com explicação, interruptor, oferta de hoje e botão de repetir | ligar e desligar persiste e cada `status` tem sua mensagem |
| 7. Insights | [chat](../front-chat-contrato.md), [diagnóstico](../diagnostico-do-anuncio.md); no contrato: Insights | chat sobre o produto, chat da home com escolha do produto, diagnóstico do anúncio e sugestões da IA | cada erro tem sua mensagem e nada é reenviado sozinho |

## Regras para quem implementa

- Um módulo por vez; só avance quando o anterior funcionar contra a API.
- Use apenas as rotas e os campos do contrato. O que não estiver lá não existe.
- Os arquivos de fluxo explicam o back: trechos sobre banco, jobs e código servem de contexto, não
  são tarefa do front.
- Não altere o repositório da API. Se a resposta real divergir do contrato, ou faltar uma rota,
  pare e avise.

## O que o back precisa ter pronto

| Item | Valor |
| --- | --- |
| API no ar | `yarn start:dev`, conforme o [README do projeto](../../README.md) |
| `CORS_ORIGINS` | `http://localhost:8080` |
| `SHOPEE_REDIRECT_URL` | `http://localhost:8080/callback` |
