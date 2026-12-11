# ADR-028 - A oferta relâmpago segue a Shopee

- **Status:** Aceito

## Contexto
O lojista quer a oferta relâmpago repetida todo dia sem cadastrar à mão, e ajustar preços sem um
segundo lugar para manter.

## Decisão
Módulo `flash.sale`. A origem de cada dia é a oferta mais recente que está na Shopee; o banco guarda
só quem ligou a automação e o histórico das execuções.

Rejeitado: um modelo salvo no shopeelytics, que o lojista teria de atualizar a cada mudança.

Rejeitado: o módulo dentro de `shopee.connection`, que cuida de autorização.

## Consequências
- O lojista ajusta tudo no Seller Center.
- Uma promoção de um dia se repete até ser desfeita na oferta seguinte.
- É a primeira escrita do sistema na loja: criar, adicionar itens e apagar oferta própria.
- O agendamento é em memória: vale para uma instância da API.
