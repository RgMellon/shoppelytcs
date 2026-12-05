import { listProducts } from './ordering';
import type { ProductState } from './profit';

const ranked = (
  itemId: string,
  netProfit: number | null,
  revenue = 0,
  status: ProductState = netProfit === null ? 'no_data' : 'healthy',
) => ({ itemId, netProfit, revenue, status });

const ids = (products: { itemId: string }[]) => products.map((p) => p.itemId);

describe('product list', () => {
  it('goes from the lowest profit up, unknown profit last by revenue', () => {
    const products = [
      ranked('1', null, 10),
      ranked('2', 5),
      ranked('30', -10),
      ranked('4', null, 90),
      ranked('10', 5),
      ranked('5', null, 10),
      ranked('9', -50),
    ];

    expect(ids(listProducts(products))).toEqual([
      '9',
      '30',
      '2',
      '10',
      '4',
      '1',
      '5',
    ]);
  });

  it('keeps only the asked state', () => {
    const products = [ranked('1', -1, 0, 'loss'), ranked('2', 1)];

    expect(ids(listProducts(products, 'loss'))).toEqual(['1']);
    expect(ids(listProducts(products, 'no_sales'))).toEqual([]);
  });
});
