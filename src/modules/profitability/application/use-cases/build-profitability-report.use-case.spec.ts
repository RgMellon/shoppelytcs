import {
  NOW,
  product,
  sale,
  shop,
} from '../../../../../test/support/profitability-data';
import type { ShopData } from '../../domain/shop-data';
import { BuildProfitabilityReportUseCase } from './build-profitability-report.use-case';
import { GetProductProfitUseCase } from './get-product-profit.use-case';
import { ListProductProfitsUseCase } from './list-product-profits.use-case';
import { SummarizeProfitabilityUseCase } from './summarize-profitability.use-case';

const reading = (data: ShopData) => ({ read: () => Promise.resolve(data) });
const clock = () => NOW;

function keysOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keysOf);
  if (!value || typeof value !== 'object' || value instanceof Date) return [];
  return Object.entries(value).flatMap(([key, inner]) => [
    key,
    ...keysOf(inner),
  ]);
}

describe('profitability report', () => {
  const data = shop({
    products: [product(), product({ itemId: '200' })],
    items: [sale(), sale({ itemId: '200', price: 0 })],
  });
  const report = () =>
    new BuildProfitabilityReportUseCase(reading(data), clock).execute(
      'ana',
      '30d',
    );

  it('carries the same numbers as the summary, the list and the detail', async () => {
    const built = await report();
    const summary = await new SummarizeProfitabilityUseCase(
      reading(data),
      clock,
    ).execute('ana', '30d');
    const list = await new ListProductProfitsUseCase(
      reading(data),
      clock,
    ).execute('ana', { period: '30d', page: 1, pageSize: 100 });
    const detail = await new GetProductProfitUseCase(
      reading(data),
      clock,
    ).execute('ana', '100', '30d');

    expect(summary).toMatchObject(built.summary);
    expect(built.products).toMatchObject(list.items);
    expect(built.products.find((p) => p.itemId === '100')).toEqual({
      ...detail.product,
      variants: detail.variants,
    });
    expect(built).toMatchObject({
      generatedAt: NOW,
      complete: false,
      periodEnd: 'yesterday',
    });
  });

  it('explains every field it uses', async () => {
    const built = await report();
    const unexplained = keysOf({ ...built, legend: undefined }).filter(
      (key) => !(key in built.legend),
    );

    expect(unexplained).toEqual([]);
    expect(built.limitations).toHaveLength(7);
  });
});
