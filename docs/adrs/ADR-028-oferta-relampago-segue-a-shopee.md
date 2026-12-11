# ADR-028 - A oferta relâmpago segue a Shopee

- **Status:** Aceito

## Contexto
O lojista quer a oferta relâmpago repetida todo dia sem cadastrar à mão, e ajustar preços sem um
segundo lugar para manter.

## Decisão
Módulo `flash.sale`. A origem de cada dia é a oferta mais recente que está na Shopee; o banco guarda
só quem ligou a automação e o histórico das execuções.

Regras que decorrem disso:

- **Oferta feita à mão não é sobrescrita.** Se o dia já tem oferta, o sistema não altera nada, e ela
  vira a base dos dias seguintes, desde que ativa.
- **O estoque copiado é o cadastrado na oferta**, não o que sobrou das vendas. Mudado na Shopee, o
  número novo passa adiante. Verificado em 2026-12-11: as vendas não alteram o campo.
- **Produto novo só entra se estiver na oferta mais recente.** O sistema não escolhe produtos do
  catálogo.

Rejeitado: um modelo salvo no shopeelytics, que o lojista teria de atualizar a cada mudança.

Rejeitado: o módulo dentro de `shopee.connection`, que cuida de autorização.

## Consequências
- O lojista ajusta tudo no Seller Center, inclusive a entrada e a saída de produtos.
- Uma promoção de um dia se repete até ser desfeita na oferta seguinte.
- É a primeira escrita do sistema na loja: criar, adicionar itens e apagar oferta própria.
- O agendamento é em memória: vale para uma instância da API.
