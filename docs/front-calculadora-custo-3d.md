# Aba de custos: calculadora de custo 3D

**Situação:** plano para o front. O back não muda: a calculadora só ajuda a digitar e o resultado
vai para o `unitCost` que a API já aceita (ver `front-custos-novo-contrato.md`).

## O que é

Um botão "Calcular (impressão 3D)" ao lado do campo "Custo da unidade". Ele abre uma calculadora
com os dados da impressão e devolve o resultado para o campo. Quem não imprime em 3D ignora o
botão. Não há pergunta de perfil, flag de conta nem tabela nova.

```mermaid
flowchart LR
    A[Campo Custo da unidade] -->|clica em Calcular| B[Calculadora 3D]
    B -->|Usar este valor| A
    A -->|PUT /catalog/products/:itemId/variants/:modelId/cost| C[API]
```

## Campos da calculadora

| Campo | Rótulo sugerido | Regra |
| --- | --- | --- |
| Gramas usadas | Filamento usado (g) | número a partir de 0 |
| Preço do quilo | Preço do filamento (R$/kg) | número a partir de 0, até 2 casas |
| Energia | Energia (R$) | número a partir de 0, até 2 casas; valor em reais por unidade |
| Reserva de falha | Reserva de falha (R$) | número a partir de 0, até 2 casas; valor em reais por unidade |

Nada disso é enviado nem guardado: só o resultado vai para o `unitCost`.

## A conta

```
filamento = arredondar(gramas × preço do quilo ÷ 1000, 2)
unitCost  = filamento + energia + reserva de falha
```

Arredondar meio centavo para cima (`0,005` vira `0,01`), igual ao que o back fazia antes. Cuidado
com ponto flutuante: `35 * 68 / 1000` pode dar `2.3800000000000003`. Calcule em centavos
inteiros ou arredonde com `Math.round(x * 100) / 100` sobre um valor já corrigido.

Exemplo fixo, para conferir a implementação:

| Entrada | Valor |
| --- | --- |
| Gramas | 35 |
| Preço do quilo | R$ 68,00 |
| Energia | R$ 0,00 |
| Reserva de falha | R$ 0,18 |
| **Resultado** | **R$ 2,56** |

Mais um para o arredondamento: 10 g × R$ 50,50/kg = 0,505, que vira R$ 0,51 (energia e reserva 0).

## Comportamento

1. O botão aparece em toda variação. Em kit, o `unitCost` é o custo do kit inteiro: a calculadora
   deve ser preenchida com o total de filamento do kit.
2. Ao abrir, os campos vêm vazios. A calculadora não lê o `unitCost` atual, porque não dá para
   voltar do total para as entradas.
3. O resultado aparece ao vivo, formatado em reais.
4. "Usar este valor" copia o resultado para o campo "Custo da unidade" e fecha a calculadora. Não
   salva sozinho: o usuário ainda clica em salvar, que faz o `PUT` de sempre.
5. Com qualquer campo vazio ou inválido, o resultado fica desabilitado e o botão "Usar este valor"
   também.
6. O botão "Calcular" não depende de pergunta nenhuma. Se depois o botão incomodar quem não é 3D,
   o front pode esconder atrás de uma escolha guardada em `localStorage`, sem mexer no back.

## O que não entra

- Embalagem: continua no próprio campo `packagingCost`.
- Taxa da Shopee: a API calcula pelo preço de cada venda.
- Energia em kWh × horas × tarifa e reserva de falha em percentual: ficam para depois, se
  alguém pedir.
- Guardar gramas ou preço do quilo por variação ou por material: só entra se a calculadora
  precisar lembrar os valores entre visitas.

## Quando o back entra

Só se uma destas coisas mudar:

- Guardar o perfil da conta (vende 3D) para usar em insights ou métricas, ou para valer em mais de
  um navegador.
- Guardar as entradas, o que pede tabela de materiais (nome e preço do quilo) e a variação
  apontando para ela.
