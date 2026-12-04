import { DomainError } from '../../../../common/errors/domain.error';
import { ShopeeRequestFailedError } from '../../../../common/errors/shopee.errors';
import { SyncGuard } from '../../../../common/sync/sync-guard';
import type { CatalogRepository } from '../../domain/catalog.repository';
import type {
  CatalogSession,
  CatalogSource,
  ProductDetail,
} from '../../domain/catalog.source';
import type { CatalogOwner } from '../../domain/product';
import { assembleProduct } from '../../domain/product-assembly';
import { syncStatus, type SyncSummary } from '../../domain/sync-run';

const DETAIL_CHUNK = 50;
const CONSECUTIVE_FAILURE_LIMIT = 5;

interface Walk {
  session: CatalogSession;
  owner: CatalogOwner;
  summary: SyncSummary;
  failuresInARow: number;
}

export class SyncCatalogUseCase {
  private readonly guard = new SyncGuard();

  constructor(
    private readonly catalog: CatalogRepository,
    private readonly source: CatalogSource,
    private readonly now: () => Date = () => new Date(),
  ) {}

  execute(userId: string): Promise<SyncSummary> {
    return this.guard.run(userId, () => this.sync(userId));
  }

  private async sync(userId: string) {
    const session = await this.source.open(userId);
    const owner = { userId, shopId: session.shopId };
    const walk: Walk = {
      session,
      owner,
      failuresInARow: 0,
      summary: {
        status: 'failed',
        productsFound: 0,
        productsSaved: 0,
        variantsSaved: 0,
        productsFailed: 0,
        productsDeactivated: 0,
        errors: [],
      },
    };
    await this.catalog.startRun(owner, this.now());
    try {
      const coveredCatalog = await this.walkCatalog(walk);
      await this.catalog.finishRun(owner, {
        finishedAt: this.now(),
        summary: walk.summary,
        coveredCatalog: coveredCatalog && walk.summary.status !== 'failed',
      });
      return walk.summary;
    } catch (error) {
      walk.summary.status = 'failed';
      walk.summary.errors.push({ itemId: null, code: errorCode(error) });
      await this.catalog.finishRun(owner, {
        finishedAt: this.now(),
        summary: walk.summary,
        coveredCatalog: false,
      });
      throw error;
    }
  }

  private async walkCatalog(walk: Walk): Promise<boolean> {
    const itemIds = await walk.session.listActiveItemIds();
    walk.summary.productsFound = itemIds.length;
    const covered = await this.saveProducts(walk, itemIds);
    const confirmed = !covered || (await this.deactivateGone(walk, itemIds));
    walk.summary.status = syncStatus(walk.summary, {
      listingUnconfirmed: !confirmed,
    });
    return covered;
  }

  private async saveProducts(walk: Walk, itemIds: string[]) {
    for (let start = 0; start < itemIds.length; start += DETAIL_CHUNK) {
      const chunk = itemIds.slice(start, start + DETAIL_CHUNK);
      const details = await settle(() => walk.session.details(chunk));
      for (const itemId of chunk) {
        const saved = await settle(async () => {
          if ('failure' in details) throw details.failure;
          await this.saveProduct(walk, details.value.get(itemId), itemId);
        });
        if (!('failure' in saved)) {
          walk.failuresInARow = 0;
          continue;
        }
        walk.summary.productsFailed += 1;
        walk.summary.errors.push({ itemId, code: errorCode(saved.failure) });
        walk.failuresInARow += 1;
        if (walk.failuresInARow === CONSECUTIVE_FAILURE_LIMIT) return false;
      }
    }
    return true;
  }

  private async saveProduct(
    { session, owner, summary }: Walk,
    detail: ProductDetail | null | undefined,
    itemId: string,
  ) {
    if (!detail) throw new ShopeeRequestFailedError('unexpected_response');
    const product = assembleProduct(detail, await session.variants(itemId));
    if (!product) throw new ShopeeRequestFailedError('unexpected_response');
    await this.catalog.saveProduct(owner, product, this.now());
    summary.productsSaved += 1;
    summary.variantsSaved += product.variants.length;
  }

  private async deactivateGone(
    { session, owner, summary }: Walk,
    listed: string[],
  ) {
    const missing = without(
      await this.catalog.listPresentItemIds(owner),
      listed,
    );
    if (!missing.length) return true;
    const second = await settle(() => session.listActiveItemIds());
    if ('failure' in second) {
      summary.errors.push({ itemId: null, code: errorCode(second.failure) });
      return false;
    }
    const gone = without(missing, second.value);
    await this.catalog.deactivate(owner, gone);
    summary.productsDeactivated = gone.length;
    return true;
  }
}

async function settle<T>(
  work: () => Promise<T>,
): Promise<{ value: T } | { failure: ShopeeRequestFailedError }> {
  try {
    return { value: await work() };
  } catch (error) {
    if (error instanceof ShopeeRequestFailedError) return { failure: error };
    throw error;
  }
}

function without(ids: string[], excluded: string[]) {
  const skip = new Set(excluded);
  return ids.filter((id) => !skip.has(id));
}

function errorCode(error: unknown) {
  if (error instanceof ShopeeRequestFailedError) {
    return error.shopeeError ?? 'no_response';
  }
  return error instanceof DomainError ? error.code : 'internal_error';
}
