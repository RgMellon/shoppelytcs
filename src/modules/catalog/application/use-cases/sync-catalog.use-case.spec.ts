import {
  FakeCatalogRepository,
  FakeCatalogSource,
} from '../../../../../test/support/catalog-fakes';
import {
  ShopeeRequestFailedError,
  ShopeeShopChangedError,
} from '../../../../common/errors/shopee.errors';
import { SyncAlreadyRunningError } from '../../../../common/errors/sync.errors';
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

  const fail = (code?: string) => () => {
    throw new ShopeeRequestFailedError(code);
  };

  it('inactivates only what is missing from two listings', async () => {
    const { catalog, source, run } = setup();
    source.add('1', '2', '3');
    await run();
    source.listingCalls = 0;
    source.listings = [() => ['1'], () => ['1', '2']];
    const summary = await run();
    expect(summary).toMatchObject({
      status: 'success',
      productsDeactivated: 1,
    });
    expect(source.listingCalls).toBe(2);
    expect(['1', '2', '3'].map((id) => catalog.saved(id).status)).toEqual([
      'NORMAL',
      'NORMAL',
      'INACTIVE',
    ]);
  });

  it('lists only once when nothing is missing', async () => {
    const { source, run } = setup();
    source.add('1');
    await run();
    expect(source.listingCalls).toBe(1);
  });

  it('inactivates nothing when the second listing fails', async () => {
    const { catalog, source, run } = setup();
    source.add('1');
    await run();
    source.listingCalls = 0;
    source.listings = [() => [], fail('unexpected_response')];
    const summary = await run();
    expect(summary).toMatchObject({
      status: 'partial',
      productsDeactivated: 0,
      errors: [{ itemId: null, code: 'unexpected_response' }],
    });
    expect(catalog.saved('1').status).toBe('NORMAL');
    expect(catalog.runs.at(-1)!.coveredCatalog).toBe(true);
  });

  it('saves nothing when the first listing fails', async () => {
    const { catalog, source, run } = setup();
    source.listings = [fail()];
    await expect(run()).rejects.toThrow(ShopeeRequestFailedError);
    expect(catalog.products.size).toBe(0);
    expect(catalog.runs).toMatchObject([
      {
        coveredCatalog: false,
        summary: {
          status: 'failed',
          errors: [{ itemId: null, code: 'no_response' }],
        },
      },
    ]);
  });

  it('carries on past a product that fails', async () => {
    const { catalog, source, run } = setup();
    source.add('1', '2', '3', '4');
    source.failingVariants.add('2');
    source.products.get('3')!.variants = [];
    source.products.set('4', {
      ...source.products.get('4')!,
      variants: [source.variant('1'), null],
    });
    const summary = await run();
    expect(summary).toMatchObject({
      status: 'partial',
      productsSaved: 1,
      productsFailed: 3,
      errors: [
        { itemId: '2', code: 'error_server' },
        { itemId: '3', code: 'unexpected_response' },
        { itemId: '4', code: 'unexpected_response' },
      ],
    });
    expect([...catalog.products.keys()]).toEqual(['1']);
    expect(catalog.runs.at(-1)!.coveredCatalog).toBe(true);
  });

  it('keeps a stored product it could not read again', async () => {
    const { catalog, source, run } = setup();
    source.add('1');
    await run();
    source.failingVariants.add('1');
    expect((await run()).status).toBe('failed');
    expect(catalog.saved('1')).toMatchObject({ status: 'NORMAL' });
    expect(catalog.runs.at(-1)!.coveredCatalog).toBe(false);
  });

  it('stops after 5 failures in a row and inactivates nothing', async () => {
    const { catalog, source, run } = setup();
    source.add('old');
    await run();
    source.products.clear();
    const ids = Array.from({ length: 12 }, (_, i) => String(i + 1));
    source.add(...ids);
    ids.slice(1).forEach((id) => source.failingVariants.add(id));
    source.variantCalls.length = 0;
    const summary = await run();
    expect(summary).toMatchObject({
      status: 'partial',
      productsSaved: 1,
      productsFailed: 5,
      productsDeactivated: 0,
    });
    expect(source.variantCalls).toHaveLength(6);
    expect(catalog.saved('old').status).toBe('NORMAL');
    expect(catalog.runs.at(-1)!.coveredCatalog).toBe(false);
  });

  it('does not count failures that are not in a row', async () => {
    const { source, run } = setup();
    const ids = Array.from({ length: 10 }, (_, i) => String(i + 1));
    source.add(...ids);
    ids
      .filter((id) => id !== '5')
      .forEach((id) => source.failingVariants.add(id));
    expect(await run()).toMatchObject({ productsSaved: 1, productsFailed: 9 });
  });

  it('counts a failed group of details against every product in it', async () => {
    const { source, run } = setup();
    source.add('1', '2', '3', '4', '5', '6');
    source.failDetails = true;
    expect(await run()).toMatchObject({ status: 'failed', productsFailed: 5 });
  });

  it('stops when the connection changes, keeping what was saved', async () => {
    const { catalog, source, run } = setup();
    source.add('1', '2', '3');
    source.onVariants = (id) =>
      id === '2'
        ? Promise.reject(new ShopeeShopChangedError())
        : Promise.resolve();
    await expect(run()).rejects.toThrow(ShopeeShopChangedError);
    expect([...catalog.products.keys()]).toEqual(['1']);
    expect(catalog.runs.at(-1)).toMatchObject({
      coveredCatalog: false,
      summary: {
        status: 'failed',
        productsSaved: 1,
        errors: [{ itemId: null, code: 'shopee_shop_changed' }],
      },
    });
  });

  it('runs one sync per user at a time', async () => {
    const { source } = setup();
    const useCase = new SyncCatalogUseCase(new FakeCatalogRepository(), source);
    source.add('1');
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    source.onVariants = () => held;
    const first = useCase.execute('ana');
    await expect(useCase.execute('ana')).rejects.toThrow(
      SyncAlreadyRunningError,
    );
    const other = useCase.execute('bia');
    release();
    await expect(Promise.all([first, other])).resolves.toHaveLength(2);
    await expect(useCase.execute('ana')).resolves.toBeDefined();
  });
});
