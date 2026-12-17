# ADR-032 - Fotos do catálogo em três tabelas

- **Status:** Aceito

## Contexto
O catálogo passa a mostrar a capa de cada produto e, no detalhe, a galeria e a foto de cada variação.
A Shopee devolve a galeria em `get_item_base_info` (`image.image_url_list`) e, em `get_model_list`,
as opções de cada variação (`tier_variation[].option_list[]`, com `image.image_url`) e o `tier_index`
de cada modelo. A foto pertence à opção, não à variação: "Azul" tem uma foto e Azul-P, Azul-M e
Azul-G a compartilham.

## Decisão
Três tabelas novas, sem alterar `products` nem `product_variants`:

- `product_images (product_id, position, url)`: a galeria em ordem; a capa é a `position = 0`.
- `product_options (product_id, tier, position, name, image_url)`: cada opção, com a sua foto.
- `product_variant_options (variant_id, option_id)`: de quais opções cada variação é feita.

A foto da variação é a da primeira opção dela que tem foto. Não há chamada nova à Shopee: a galeria
vem de uma chamada que o sync já faz, e as opções vêm da resposta do `get_model_list`, que já era lido.

A cada sync de um produto, as três tabelas são apagadas e regravadas na mesma transação do produto.
São cópias do que está na Shopee: não guardam nada que o lojista digitou, ao contrário do custo
([ADR-010](ADR-010-catalogo-nao-apaga.md)). Foto ausente ou ilegível vira lista vazia e não falha o
produto, porque o sync não deve cair por causa de uma imagem.

Rejeitados:
- `String[]` em `products`: quebra a 1FN e não permite ordenar nem consultar a capa por índice.
- `image_url` em `product_variants`: repete a mesma URL em cada tamanho da mesma cor, uma dependência
  transitiva (variação → opção → foto) que fere a 3FN.

## Consequências
- A listagem lê só a capa (`position = 0`, uma busca no índice `unique(product_id, position)`); o
  detalhe lê galeria, opções e ligações. As leituras que não mostram foto (lucro, insights, custos)
  não carregam as tabelas novas.
- O nome do tier ("Cor", "Tamanho") não é guardado, porque nada o usa. Se o front precisar, entra
  uma `product_tiers`.
- As URLs são as da Shopee e podem sair do ar; o catálogo não copia os arquivos.
- Produtos já sincronizados só ganham fotos no próximo `POST /catalog/sync`.
