import type { Pacer } from '../../../../common/shopee/pacer';
import {
  integer,
  optionalNumber,
  optionalText,
  record,
  records,
  type Payload,
} from '../../../../common/shopee/payload';
import { withRetries } from '../../../../common/shopee/retry';
import type { ShopeeShopGateway } from '../../../shopee.connection/application/shopee-shop.gateway';
import type { FlashSale, SaleOffer } from '../../domain/flash-sale';
import type {
  FlashSaleSession,
  FlashSaleSource,
} from '../../domain/flash-sale.source';

const PAGE = { offset: '0', limit: '100' };

type Gateway = Pick<ShopeeShopGateway, 'session'>;
type ShopSession = Awaited<ReturnType<Gateway['session']>>;

export class ShopeeFlashSaleApi implements FlashSaleSource {
  constructor(
    private readonly gateway: Gateway,
    private readonly pacer: Pick<Pacer, 'wait'>,
    private readonly pause: (ms: number) => Promise<void>,
  ) {}

  async open(userId: string): Promise<FlashSaleSession> {
    const session = await this.gateway.session(userId, () => this.pacer.wait());
    return {
      shopId: session.shopId,
      sales: () => this.sales(session),
      offers: (saleId) => this.offers(session, saleId),
    };
  }

  private async sales(session: ShopSession): Promise<FlashSale[]> {
    const response = await this.get(session, 'get_shop_flash_sale_list', {
      type: '0',
      ...PAGE,
    });
    return records(response.flash_sale_list ?? []).map(toSale);
  }

  private async offers(
    session: ShopSession,
    saleId: string,
  ): Promise<SaleOffer[]> {
    const response = await this.get(session, 'get_shop_flash_sale_items', {
      flash_sale_id: saleId,
      ...PAGE,
    });
    const items = records(response.item_info ?? []);
    const models = records(response.models ?? []);
    const names = new Map(
      items.map((item) => [integer(item.item_id), optionalText(item.item_name)]),
    );
    const withModels = new Set(models.map((model) => integer(model.item_id)));
    return [
      ...models.map((model) =>
        toOffer(
          model,
          integer(model.model_id),
          model.status,
          names.get(integer(model.item_id)) ?? null,
        ),
      ),
      ...items
        .filter((item) => !withModels.has(integer(item.item_id)))
        .map((item) =>
          toOffer(
            item,
            null,
            item.item_status,
            optionalText(item.item_name),
          ),
        ),
    ];
  }

  private get(
    session: ShopSession,
    endpoint: string,
    query: Record<string, string>,
  ): Promise<Payload> {
    return withRetries(async () => {
      const body = await session.request({
        method: 'GET',
        path: `/api/v2/shop_flash_sale/${endpoint}`,
        query,
      });
      return record(body.response);
    }, this.pause);
  }
}

function toSale(sale: Payload): FlashSale {
  return {
    id: String(integer(sale.flash_sale_id)),
    timeslotId: String(integer(sale.timeslot_id)),
    status: integer(sale.status),
    type: integer(sale.type),
    startsAt: new Date(integer(sale.start_time) * 1000),
    endsAt: new Date(integer(sale.end_time) * 1000),
    itemCount: integer(sale.item_count),
  };
}

function toOffer(
  row: Payload,
  modelId: number | null,
  status: unknown,
  name: string | null,
): SaleOffer {
  return {
    itemId: String(integer(row.item_id)),
    modelId: modelId === null ? null : String(modelId),
    name: optionalText(row.model_name) ?? name,
    price: optionalNumber(row.input_promotion_price) ?? 0,
    stock: optionalNumber(row.campaign_stock) ?? 0,
    purchaseLimit: optionalNumber(row.purchase_limit) ?? 0,
    enabled: status === 1,
  };
}
