import {
  FakeCatalogRepository,
  FakeCatalogSource,
} from '../../../../../test/support/catalog-fakes';
import { SyncCatalogUseCase } from './sync-catalog.use-case';

function setup() {
  const catalog = new FakeCatalogRepository();
  const source = new FakeCatalogSource();
  const useCase = new SyncCatalogUseCase(catalog, source);
  return { catalog, source, run: () => useCase.execute('user') };
}

describe('SyncCatalogUseCase', () => {
  it('asks details in groups of 50 and variants once per product', async () => {
    const { source, run } = setup();
    source.add(...Array.from({ length: 120 }, (_, i) => String(i + 1)));
    const summary = await run();
    expect(source.detailCalls.map((ids) => ids.length)).toEqual([50, 50, 20]);
    expect(source.variantCalls).toHaveLength(120);
    expect(summary).toMatchObject({ productsFound: 120, productsSaved: 120 });
  });

  it('gives a product without variations the model 0', async () => {
    const { catalog, source, run } = setup();
    source.add('1');
    source.products.get('1')!.detail.hasModel = false;
    source.products.get('1')!.variants = [
      { ...source.variant('999'), price: 5 },
    ];
    await run();
    expect(catalog.saved('1').variants).toMatchObject([
      { modelId: '0', price: 5 },
    ]);
  });

  it('falls back to the product price when it has no model at all', async () => {
    const { catalog, source, run } = setup();
    source.add('1');
    Object.assign(source.products.get('1')!.detail, {
      hasModel: false,
      ownVariant: { ...source.variant('0'), price: 7 },
    });
    source.products.get('1')!.variants = [];
    await run();
    expect(catalog.saved('1').variants).toMatchObject([
      { modelId: '0', price: 7 },
    ]);
  });
});
