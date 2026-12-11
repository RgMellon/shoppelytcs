# Aba de custos: custo unitário

**Situação:** pronto na branch `feat/unit-cost`, ainda não publicado. Publicar o front logo depois
do backend: antes dele, a API recusa os campos novos; depois dele, recusa os antigos.

## O que muda

O custo deixa de ser de impressão 3D e passa a servir para qualquer produto: quanto custa ter uma
unidade (produzir ou comprar) e quanto custa a embalagem. A taxa da Shopee continua fora: a API a
calcula pelo preço de cada venda.

| Antes | Depois |
| --- | --- |
| `filamentGrams`, `filamentPricePerKg`, `energyCost`, `failureReserve` | `unitCost` |
| `packagingCost` | `packagingCost` (igual) |
| `filamentCost` (só leitura) | não existe mais |

Os custos já cadastrados foram convertidos: `unitCost` = filamento + energia + reserva de falha. O
lucro não muda.

## Salvar

`PUT /catalog/products/{itemId}/variants/{modelId}/cost`, uma requisição por variação, com
`Authorization: Bearer <token>`.

```json
{ "unitCost": 12.5, "packagingCost": 1.5, "notes": null }
```

| Campo | Rótulo sugerido | Regra |
| --- | --- | --- |
| `unitCost` | Custo da unidade (R$) | número a partir de 0, até 2 casas; no kit, o custo do kit inteiro |
| `packagingCost` | Embalagem (R$) | número a partir de 0, até 2 casas; `0` se não usa embalagem |
| `notes` | Observações | opcional, até 2000 caracteres |

- Enviar qualquer campo antigo, mesmo como `null`, retorna 400.
- Continuar enviando todos os campos: o que não for enviado é apagado.

## Ler

`GET /catalog/products/{itemId}/costs` e `GET .../variants/{modelId}/cost` devolvem `unitCost`,
`packagingCost`, `notes` e `isComplete`. Um custo fica completo com `unitCost` e `packagingCost`
preenchidos; `0` vale.

## O que fazer no formulário

1. Trocar gramas, preço do quilo, energia e reserva de falha por um campo "Custo da unidade".
2. Manter o campo de embalagem.
3. Tirar o "custo do filamento" calculado.
