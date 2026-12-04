import { ShopeeRequestFailedError } from '../../../../common/errors/shopee.errors';
import type { Pacer } from '../../../../common/shopee/pacer';
import {
  flag,
  integer,
  optionalNumber,
  optionalText,
  record,
  records,
  text,
  type Payload,
} from '../../../../common/shopee/payload';
import type { ShopeeShopGateway } from '../../../shopee.connection/application/shopee-shop.gateway';
import type {
  CatalogSession,
  CatalogSource,
  ProductDetail,
} from '../../domain/catalog.source';
import {
  ACTIVE_STATUS,
  DEFAULT_MODEL_ID,
  type SyncedVariant,
} from '../../domain/product';

const PAGE_SIZE = 100;
const RETRY_DELAYS_MS = [1_000, 3_000];

type Gateway = Pick<ShopeeShopGateway, 'session'>;
type ShopSession = Awaited<ReturnType<Gateway['session']>>;

export class ShopeeCatalogApi implements CatalogSource {
  constructor(
    private readonly gateway: Gateway,
    private readonly pacer: Pick<Pacer, 'wait'>,
    private readonly pause: (ms: number) => Promise<void>,
  ) {}

  async open(userId: string): Promise<CatalogSession> {
    const session = await this.gateway.session(userId, () => this.pacer.wait());
    return {
      shopId: session.shopId,
      listActiveItemIds: () => this.listActiveItemIds(session),
      details: (itemIds) => this.details(session, itemIds),
      variants: (itemId) => this.variants(session, itemId),
    };
  }

  private async listActiveItemIds(session: ShopSession) {
    const ids = new Set<string>();
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const page = await this.get(session, 'get_item_list', {
        offset: String(offset),
        page_size: String(PAGE_SIZE),
        item_status: ACTIVE_STATUS,
      });
      const hasNext = flag(page.has_next_page);
      const announcesNone = page.total_count === 0 && !hasNext;
      const items =
        page.item === undefined && announcesNone ? [] : records(page.item);
      if (!offset && !items.length && !announcesNone) malformed();
      if (hasNext && !items.length) malformed();
      for (const item of items) ids.add(String(integer(item.item_id)));
      if (!hasNext) return [...ids];
    }
  }

  private async details(session: ShopSession, itemIds: string[]) {
    const response = await this.get(session, 'get_item_base_info', {
      item_id_list: itemIds.join(','),
    });
    const details = new Map<string, ProductDetail | null>();
    for (const item of records(response.item_list)) {
      const itemId = String(integer(item.item_id));
      details.set(
        itemId,
        attempt(() => toDetail(itemId, item)),
      );
    }
    return details;
  }

  private async variants(session: ShopSession, itemId: string) {
    const response = await this.get(session, 'get_model_list', {
      item_id: itemId,
    });
    return records(response.model).map((model) =>
      attempt(() =>
        toVariant(
          String(integer(model.model_id)),
          optionalText(model.model_name),
          model,
        ),
      ),
    );
  }

  private async get(
    session: ShopSession,
    endpoint: string,
    query: Record<string, string>,
  ): Promise<Payload> {
    for (let tries = 0; ; tries += 1) {
      try {
        const body = await session.request({
          method: 'GET',
          path: `/api/v2/product/${endpoint}`,
          query,
        });
        return record(body.response);
      } catch (error) {
        const retriable =
          error instanceof ShopeeRequestFailedError &&
          error.shopeeError !== 'unexpected_response';
        if (!retriable || tries === RETRY_DELAYS_MS.length) throw error;
        await this.pause(RETRY_DELAYS_MS[tries]);
      }
    }
  }
}

function toDetail(itemId: string, item: Payload): ProductDetail {
  return {
    itemId,
    name: text(item.item_name),
    status: text(item.item_status),
    hasModel: flag(item.has_model),
    ownVariant: attempt(() => toVariant(DEFAULT_MODEL_ID, null, item)),
  };
}

function toVariant(
  modelId: string,
  name: string | null,
  source: Payload,
): SyncedVariant {
  const price = records(source.price_info)[0] ?? malformed();
  const stock = record(record(source.stock_info_v2).summary_info);
  return {
    modelId,
    name,
    price: optionalNumber(price.current_price) ?? malformed(),
    originalPrice: optionalNumber(price.original_price),
    stockAvailable: integer(stock.total_available_stock),
    stockReserved: optionalNumber(stock.total_reserved_stock) ?? 0,
  };
}

function attempt<T>(read: () => T): T | null {
  try {
    return read();
  } catch (error) {
    if (error instanceof ShopeeRequestFailedError) return null;
    throw error;
  }
}

function malformed(): never {
  throw new ShopeeRequestFailedError('unexpected_response');
}
