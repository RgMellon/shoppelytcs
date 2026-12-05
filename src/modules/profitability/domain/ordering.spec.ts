import { listAlerts, listProducts } from './ordering';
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

describe('alerts', () => {
  const alert = (
    itemId: string,
    netProfit: number | null,
    adsExpense = 0,
    revenue = 0,
    severity = 'warning',
  ) => ({ itemId, netProfit, adsExpense, revenue, diagnoses: [{ severity }] });

  it('puts the largest loss first, then ads, revenue and item', () => {
    const products = [
      alert('1', null, 200),
      alert('2', -10, 500),
      alert('3', -50),
      alert('4', 30, 200, 90),
      alert('50', 5, 1, 7),
      alert('6', null, 1, 7),
    ];

    expect(ids(listAlerts(products))).toEqual(['3', '2', '4', '1', '6', '50']);
  });

  it('leaves out good news and products with nothing to say', () => {
    const products = [
      alert('1', 10, 0, 0, 'info'),
      { ...alert('2', 10), diagnoses: [] },
      alert('3', 10, 0, 0, 'critical'),
    ];

    expect(ids(listAlerts(products))).toEqual(['3']);
  });
});
