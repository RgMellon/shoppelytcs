import type { CatalogRepository } from '../../src/modules/catalog/domain/catalog.repository';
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

  saveProduct(_: CatalogOwner, product: SyncedProduct, syncedAt: Date) {
    this.products.set(product.itemId, {
      ...product,
      syncedAt,
      variants: product.variants.map((v) => ({ ...v, isActive: true })),
    });
    return Promise.resolve();
  }

  findProduct(_: CatalogOwner, itemId: string) {
    return Promise.resolve(this.products.get(itemId) ?? null);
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

  variant(modelId: string): SyncedVariant {
    return {
      modelId,
      name: 'Preto',
      price: 10,
      originalPrice: 12,
      stockAvailable: 1,
      stockReserved: 0,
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
          ownVariant: null,
        },
        variants: [this.variant('1')],
      });
    }
  }

  open() {
    return Promise.resolve({
      shopId: 55n,
      listActiveItemIds: () => Promise.resolve([...this.products.keys()]),
      details: (itemIds: string[]) => {
        this.detailCalls.push(itemIds);
        return Promise.resolve(
          new Map(
            itemIds.map((id) => [id, this.products.get(id)?.detail ?? null]),
          ),
        );
      },
      variants: (itemId: string) => {
        this.variantCalls.push(itemId);
        return Promise.resolve(this.products.get(itemId)!.variants);
      },
    });
  }
}
