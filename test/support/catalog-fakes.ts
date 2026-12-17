import type { ProductCost } from '../../src/modules/catalog/domain/product-cost';
import { ShopeeRequestFailedError } from '../../src/common/errors/shopee.errors';
import type {
  CatalogRepository,
  FinishedRun,
} from '../../src/modules/catalog/domain/catalog.repository';
import type {
  CatalogSource,
  ProductDetail,
} from '../../src/modules/catalog/domain/catalog.source';
import type {
  CatalogOwner,
  Product,
  SyncedProduct,
  SyncedVariant,
} from '../../src/modules/catalog/domain/product';

export class FakeCatalogRepository implements CatalogRepository {
  readonly products = new Map<string, Product>();

  readonly costs = new Map<string, ProductCost>();

  listActiveProducts() {
    return Promise.resolve(
      [...this.products.values()].filter((p) => p.status === 'NORMAL'),
    );
  }

  listProducts() {
    return Promise.resolve([...this.products.values()]);
  }

  saveCost(
    _: CatalogOwner,
    itemId: string,
    modelId: string,
    cost: ProductCost,
  ) {
    this.costs.set(`${itemId}/${modelId}`, cost);
    const variant = this.saved(itemId).variants.find(
      (v) => v.modelId === modelId,
    )!;
    variant.cost = cost;
    return Promise.resolve();
  }

  findProducts() {
    const products = [...this.products.values()];
    return Promise.resolve({ products, total: products.length });
  }

  saveProduct(_: CatalogOwner, product: SyncedProduct, syncedAt: Date) {
    this.products.set(product.itemId, {
      ...product,
      syncedAt,
      variants: product.variants.map((v) => ({
        ...v,
        isActive: true,
        cost: this.costs.get(`${product.itemId}/${v.modelId}`) ?? null,
      })),
    });
    return Promise.resolve();
  }

  findProduct(_: CatalogOwner, itemId: string) {
    return Promise.resolve(this.products.get(itemId) ?? null);
  }

  listPresentItemIds() {
    return Promise.resolve(
      [...this.products.values()]
        .filter((product) => product.status !== 'INACTIVE')
        .map((product) => product.itemId),
    );
  }

  deactivate(_: CatalogOwner, itemIds: string[]) {
    for (const itemId of itemIds) this.saved(itemId).status = 'INACTIVE';
    return Promise.resolve();
  }

  startRun() {
    return Promise.resolve();
  }

  readonly runs: FinishedRun[] = [];

  finishRun(_: CatalogOwner, run: FinishedRun) {
    this.runs.push(run);
    return Promise.resolve();
  }

  state() {
    return Promise.resolve({
      lastSyncedAt: null,
      lastRun: null,
      totalProducts: 0,
      totalVariants: 0,
    });
  }

  saved(itemId: string) {
    return this.products.get(itemId)!;
  }
}

interface SourceProduct {
  detail: ProductDetail;
  variants: (SyncedVariant | null)[];
}

export class FakeCatalogSource implements CatalogSource {
  readonly products = new Map<string, SourceProduct>();
  readonly detailCalls: string[][] = [];
  readonly variantCalls: string[] = [];

  listings: (() => string[])[] = [];
  listingCalls = 0;
  failingVariants = new Set<string>();
  failDetails = false;
  onVariants: (itemId: string) => Promise<void> = () => Promise.resolve();

  private list() {
    const scripted = this.listings[this.listingCalls++];
    return scripted ? scripted() : [...this.products.keys()];
  }

  variant(modelId: string): SyncedVariant {
    return {
      modelId,
      name: 'Preto',
      price: 10,
      originalPrice: 12,
      stockAvailable: 1,
      stockReserved: 0,
      tierIndex: [],
    };
  }

  add(...itemIds: string[]) {
    for (const itemId of itemIds) {
      this.products.set(itemId, {
        detail: {
          itemId,
          name: `Produto ${itemId}`,
          status: 'NORMAL',
          hasModel: true,
          images: [],
          ownVariant: null,
        },
        variants: [this.variant('1')],
      });
    }
  }

  open() {
    return Promise.resolve({
      shopId: 55n,
      listActiveItemIds: () => Promise.resolve().then(() => this.list()),
      details: (itemIds: string[]) => {
        this.detailCalls.push(itemIds);
        if (this.failDetails) {
          return Promise.reject(new ShopeeRequestFailedError('error_server'));
        }
        return Promise.resolve(
          new Map(
            itemIds.map((id) => [id, this.products.get(id)?.detail ?? null]),
          ),
        );
      },
      variants: async (itemId: string) => {
        this.variantCalls.push(itemId);
        await this.onVariants(itemId);
        if (this.failingVariants.has(itemId)) {
          throw new ShopeeRequestFailedError('error_server');
        }
        return { variants: this.products.get(itemId)!.variants, options: [] };
      },
    });
  }
}
