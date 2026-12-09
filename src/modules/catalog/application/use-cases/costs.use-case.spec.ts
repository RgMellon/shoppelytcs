import {
  EmptyCostError,
  IncompleteFilamentError,
  ProductCostNotFoundError,
  ProductNotFoundError,
  VariantNotFoundError,
} from '../../../../common/errors/catalog.errors';
import {
  FakeCatalogRepository,
  FakeCatalogSource,
} from '../../../../../test/support/catalog-fakes';
import { CatalogAccess } from '../catalog-access';
import { GetCostUseCase } from './get-cost.use-case';
import { ListMissingCostsUseCase } from './list-missing-costs.use-case';
import { ListProductCostsUseCase } from './list-product-costs.use-case';
import { SaveCostUseCase } from './save-cost.use-case';
import { SyncCatalogUseCase } from './sync-catalog.use-case';

const complete = {
  filamentGrams: 0,
  filamentPricePerKg: 0,
  energyCost: 0,
  packagingCost: 0,
};

async function setup(shopId: bigint | null = 55n) {
  const catalog = new FakeCatalogRepository();
  const source = new FakeCatalogSource();
  source.add('1', '2');
  source.products.get('1')!.variants = [
    source.variant('11'),
    source.variant('12'),
  ];
  await new SyncCatalogUseCase(catalog, source).execute('ana');
  const access = new CatalogAccess({ shopOf: () => Promise.resolve(shopId) });
  const save = new SaveCostUseCase(catalog, access);
  return {
    catalog,
    save: (modelId: string, cost: object, itemId = '1') =>
      save.execute({ userId: 'ana', itemId, modelId, ...cost }),
    get: (modelId: string) =>
      new GetCostUseCase(catalog, access).execute('ana', '1', modelId),
    costs: () =>
      new ListProductCostsUseCase(catalog, access).execute('ana', '1'),
    missing: (page = 1, pageSize = 20) =>
      new ListMissingCostsUseCase(catalog, access).execute('ana', {
        page,
        pageSize,
      }),
  };
}

describe('product costs', () => {
  it('replaces the whole cost', async () => {
    const { save, get } = await setup();
    await save('11', { ...complete, failureReserve: 2, notes: 'x' });
    await save('11', complete);
    await expect(get('11')).resolves.toMatchObject({
      failureReserve: null,
      notes: null,
    });
  });

  it.each([
    ['all four required, as zero', complete, true],
    ['no failure reserve', { ...complete, failureReserve: null }, true],
    [
      'no filament',
      { ...complete, filamentGrams: null, filamentPricePerKg: null },
      false,
    ],
    ['no energy', { ...complete, energyCost: undefined }, false],
    ['no packaging', { ...complete, packagingCost: null }, false],
  ])('is complete with %s: %s', async (_, cost, isComplete) => {
    const { save } = await setup();
    await expect(save('11', cost)).resolves.toMatchObject({ isComplete });
  });

  it('returns the filament cost, null without grams and price', async () => {
    const { save, costs } = await setup();
    const filament = { filamentGrams: 35, filamentPricePerKg: 68 };
    await expect(save('11', filament)).resolves.toMatchObject({
      filamentCost: 2.38,
    });
    await expect(save('12', { energyCost: 1 })).resolves.toMatchObject({
      filamentCost: null,
      isComplete: false,
    });
    await expect(costs()).resolves.toMatchObject({
      variants: [
        { cost: { filamentCost: 2.38 } },
        { cost: { filamentCost: null } },
      ],
    });
  });

  it.each([
    { filamentGrams: 35 },
    { filamentPricePerKg: 68 },
    { filamentGrams: 35, filamentPricePerKg: null },
  ])('refuses half of the filament: %j', async (body) => {
    const { save, get } = await setup();
    await expect(save('11', body)).rejects.toThrow(IncompleteFilamentError);
    await expect(get('11')).rejects.toThrow(ProductCostNotFoundError);
  });

  it.each([{}, { notes: 'only notes' }])(
    'refuses a body without cost fields: %j',
    async (body) => {
      const { save } = await setup();
      await expect(save('11', body)).rejects.toThrow(EmptyCostError);
    },
  );

  it('tells a missing variant, product and cost apart', async () => {
    const { save, get } = await setup();
    await expect(save('99', complete)).rejects.toThrow(VariantNotFoundError);
    await expect(save('11', complete, '9')).rejects.toThrow(
      ProductNotFoundError,
    );
    await expect(get('11')).rejects.toThrow(ProductCostNotFoundError);
  });

  it('lists every active variant with its cost', async () => {
    const { catalog, save, costs } = await setup();
    await save('11', complete);
    await expect(costs()).resolves.toMatchObject({
      variants: [
        { modelId: '11', isComplete: true },
        { modelId: '12', cost: null, isComplete: false },
      ],
    });
    catalog.saved('1').variants[1].isActive = false;
    expect((await costs()).variants).toHaveLength(1);
  });

  it('lists what is still pending, only on active products and variants', async () => {
    const { catalog, save, missing } = await setup();
    await save('11', { energyCost: 1 });
    expect(await missing()).toMatchObject({
      total: 2,
      items: [
        {
          itemId: '1',
          variants: [
            { modelId: '11', hasCost: true },
            { modelId: '12', hasCost: false },
          ],
        },
        { itemId: '2' },
      ],
    });
    expect(await missing(2, 1)).toMatchObject({
      total: 2,
      items: [{ itemId: '2' }],
    });
    await save('11', complete);
    catalog.saved('1').variants[1].isActive = false;
    catalog.saved('2').status = 'INACTIVE';
    expect(await missing()).toMatchObject({ total: 0, items: [] });
  });

  it('shows nothing without a connected shop', async () => {
    const { get, missing } = await setup(null);
    await expect(get('11')).rejects.toThrow(ProductNotFoundError);
    expect(await missing()).toMatchObject({ total: 0, items: [] });
  });
});
