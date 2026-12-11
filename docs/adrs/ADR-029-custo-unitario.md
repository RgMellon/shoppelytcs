# ADR-029 - Custo unitário no lugar do custo de impressão 3D

- **Status:** Aceito

## Contexto
O custo de uma variação só podia ser cadastrado como impressão 3D: gramas de filamento, preço do
quilo, energia, embalagem e reserva de falha. Um lojista de outro ramo, como revenda de calçados,
não tem gramas nem energia: o custo dele é o preço de compra. Para ele o custo nunca ficava
completo e o lucro nunca aparecia.

O modelo também feria a 3FN: `filament_cost` era valor derivado de gramas e preço do quilo,
`filament_price_per_kg` é atributo do material (repetido em cada variação) e `shopee_fee_pct`
depende do preço de cada venda, não da variação.

## Decisão
`product_costs` guarda só o que depende da variação: `unit_cost` (quanto custa ter uma unidade,
produzida ou comprada), `packaging_cost` e `notes`. Os dois valores são obrigatórios para o custo
ficar completo, e `0` vale. A embalagem fica separada para que um dia se saiba quanto se gasta com
ela. A taxa da Shopee continua fora do custo: é calculada por venda, pela tabela de faixas.

O lucro passa a ser `(unit_cost + packaging_cost) × unidades`. A API recusa com 400 qualquer campo
do modelo antigo, mesmo como `null`.

A troca saiu em duas entregas, cada uma um PR:

- **A:** cria `unit_cost` e copia os custos 3D completos: `round(gramas × preço/kg ÷ 1000, 2) +
  energia + reserva de falha`, com meio centavo para cima, o mesmo arredondamento da conta antiga.
  Custo antigo incompleto fica `NULL`. Nada é apagado.
- **B:** apaga `filament_grams`, `filament_price_per_kg`, `filament_cost`, `energy_cost`,
  `failure_reserve`, `shopee_fee_pct`, `ads_cost` e a tabela `profitability_snapshots`.

Por que duas: o merge na `main` roda `prisma migrate deploy` em produção, e se a imagem nova não
responde o deploy volta só a imagem, nunca o schema. Com as colunas já apagadas, a imagem anterior
quebraria catálogo, custo, lucro e chat. Com A aditiva, a imagem anterior roda sobre o schema novo;
B só apaga o que o código de A já não lê.

Por que apagar em vez de manter: a calculadora 3D da etapa 2 só preenche `unit_cost`, então as
colunas seriam mortas e a violação de 3FN ficaria. `ads_cost` e `shopee_fee_pct` não tinham leitor;
`profitability_snapshots` guardava só valores derivados (`net_profit`, `margin_pct`) e estava sem uso
desde o [ADR-022](ADR-022-profitability-sem-tabela.md), que decidiu calcular tudo na hora.

Rejeitado: aceitar os campos antigos por um tempo e converter no servidor, que manteria o cálculo
3D vivo na API.

Rejeitado: apagar e adicionar na mesma migração, pelo risco de rollback descrito acima.

## Consequências
- Qualquer lojista informa o custo da unidade; o lucro dos produtos 3D já cadastrados não mudou
  (conferido no banco local, antes e depois da migração).
- O front precisa ser publicado logo depois do merge de A: entre os dois, salvar custo dá 400.
- O detalhamento 3D (gramas, preço do quilo, energia) deixa de existir no banco. A calculadora da
  etapa 2 recalcula a partir do que o lojista informar; se guardar as entradas, o preço do quilo vai
  para uma tabela de materiais, não para a variação.
- `product_costs` fica em 1FN, 2FN e 3FN: toda coluna depende só da variação.
- Vale a ressalva do ADR-022: se o volume pesar e um cache do lucro for preciso, é uma decisão nova
  e não a tabela apagada.
