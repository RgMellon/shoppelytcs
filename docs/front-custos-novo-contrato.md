# Aba de custos: novo contrato

**Situação:** pronto na branch `feat/fee-and-cost`, ainda não publicado. Publicar o front junto com
o backend: antes dele, a API recusa os campos novos, e depois, recusa os antigos.

## O que muda

O custo do filamento passa a ser calculado pela API, a partir das gramas e do preço do quilo. A
taxa da Shopee também: a API a calcula pelo preço de cada venda.

| Antes | Depois |
| --- | --- |
| `filamentCost` (R$, digitado) | `filamentGrams` e `filamentPricePerKg` |
| `shopeeFeePct` (digitado) | não existe mais |

## Salvar

`PUT /catalog/products/{itemId}/variants/{modelId}/cost`, uma requisição por variação, com
`Authorization: Bearer <token>`.

```json
{
  "filamentGrams": 35,
  "filamentPricePerKg": 68,
  "energyCost": 0.18,
  "packagingCost": 1,
  "failureReserve": null,
  "notes": null
}
```

| Campo | Rótulo sugerido | Regra |
| --- | --- | --- |
| `filamentGrams` | Gramas de filamento | número a partir de 0, até 2 casas; no kit, o peso do kit inteiro |
| `filamentPricePerKg` | Preço do quilo (R$) | número a partir de 0, até 2 casas |
| `energyCost` | Energia (R$) | no kit, a do kit inteiro |
| `packagingCost` | Embalagem (R$) | por venda |
| `failureReserve` | Reserva de falha (R$) | opcional |
| `notes` | Observações | opcional |

- `filamentGrams` e `filamentPricePerKg` vão juntos: os dois preenchidos ou os dois `null`.
- Enviar `filamentCost` ou `shopeeFeePct`, mesmo como `null`, retorna 400.
- Continuar enviando todos os campos: o que não for enviado é apagado.

## Ler

`GET /catalog/products/{itemId}/costs` e `GET .../variants/{modelId}/cost` passam a devolver:

- `filamentGrams` e `filamentPricePerKg`;
- `filamentCost`, calculado (gramas × preço do quilo ÷ 1000). Mostrar só como leitura e **não**
  devolver no `PUT`. Vem `null` sem gramas e preço;
- `shopeeFeePct` deixa de vir.

Um custo fica completo (`isComplete: true`) com gramas, preço do quilo, energia e embalagem.

## O que fazer no formulário

1. Remover o campo da taxa da Shopee.
2. Trocar o campo "custo do filamento" por "gramas" e "preço do quilo".
3. Mostrar o `filamentCost` calculado como informação, sem edição.
