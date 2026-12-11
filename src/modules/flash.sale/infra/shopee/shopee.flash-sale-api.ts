import type { Pacer } from '../../../../common/shopee/pacer';
import {
  addDays,
  dayOf,
  startOfDay,
} from '../../../../common/calendar/sao-paulo-calendar';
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
  Refusal,
} from '../../domain/flash-sale.source';

const PATH = '/api/v2/shop_flash_sale';
const PAGE_SIZE = 100;
const MAX_OFFSET = 1000;
const SLOT_MARGIN_MS = 60_000;
const IMAGE_URL = 'https://down-br.img.susercontent.com/file';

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
      slotOn: (day) => this.slotOn(session, day),
      create: (slotId) => this.create(session, slotId),
      add: (saleId, offers) => this.add(session, saleId, offers),
      delete: (saleId) => this.delete(session, saleId),
    };
  }

  private async sales(session: ShopSession): Promise<FlashSale[]> {
    const sales: FlashSale[] = [];
    for (let offset = 0; offset <= MAX_OFFSET; offset += PAGE_SIZE) {
      const response = await this.get(session, 'get_shop_flash_sale_list', {
        type: '0',
        offset: String(offset),
        limit: String(PAGE_SIZE),
      });
      const page = records(response.flash_sale_list ?? []).map(toSale);
      sales.push(...page);
      if (page.length < PAGE_SIZE) break;
    }
    return sales;
  }

  private async offers(
    session: ShopSession,
    saleId: string,
  ): Promise<SaleOffer[]> {
    const response = await this.get(session, 'get_shop_flash_sale_items', {
      flash_sale_id: saleId,
      offset: '0',
      limit: String(PAGE_SIZE),
    });
    const items = records(response.item_info ?? []);
    const models = records(response.models ?? []);
    const names = new Map(
      items.map((item) => [
        integer(item.item_id),
        optionalText(item.item_name),
      ]),
    );
    const images = new Map(
      items.map((item) => [integer(item.item_id), imageUrl(item.image)]),
    );
    const withModels = new Set(models.map((model) => integer(model.item_id)));
    return [
      ...models.map((model) =>
        toOffer(
          model,
          integer(model.model_id),
          model.status,
          names.get(integer(model.item_id)) ?? null,
          images.get(integer(model.item_id)) ?? null,
        ),
      ),
      ...items
        .filter((item) => !withModels.has(integer(item.item_id)))
        .map((item) =>
          toOffer(
            item,
            null,
            item.item_status ?? item.status,
            optionalText(item.item_name),
            imageUrl(item.image),
          ),
        ),
    ];
  }

  private async slotOn(session: ShopSession, day: string) {
    const from = Math.max(
      startOfDay(day).getTime(),
      Date.now() + SLOT_MARGIN_MS,
    );
    const slots = await withRetries(async () => {
      const body = await session.request({
        method: 'GET',
        path: `${PATH}/get_time_slot_id`,
        query: {
          start_time: String(Math.floor(from / 1000)),
          end_time: String(startOfDay(addDays(day, 2)).getTime() / 1000),
        },
      });
      return records(body.response);
    }, this.pause);
    const slot = slots.find(
      (slot) => dayOf(new Date(integer(slot.start_time) * 1000)) === day,
    );
    return slot ? String(integer(slot.timeslot_id)) : null;
  }

  private async create(session: ShopSession, slotId: string) {
    const response = await this.post(session, 'create_shop_flash_sale', {
      timeslot_id: Number(slotId),
    });
    return String(integer(response.flash_sale_id));
  }

  private async add(
    session: ShopSession,
    saleId: string,
    offers: SaleOffer[],
  ): Promise<Refusal[]> {
    const response = await this.post(session, 'add_shop_flash_sale_items', {
      flash_sale_id: Number(saleId),
      items: toItems(offers),
    });
    return records(response.failed_items ?? []).map((failed) => ({
      itemId: String(integer(failed.item_id)),
      modelId: failed.model_id ? String(integer(failed.model_id)) : null,
      reason: optionalText(failed.err_msg) ?? 'refused',
    }));
  }

  private async delete(session: ShopSession, saleId: string) {
    await this.post(session, 'delete_shop_flash_sale', {
      flash_sale_id: Number(saleId),
    });
  }

  private async post(
    session: ShopSession,
    endpoint: string,
    body: Payload,
  ): Promise<Payload> {
    const answer = await session.request({
      method: 'POST',
      path: `${PATH}/${endpoint}`,
      body,
    });
    return record(answer.response);
  }

  private get(
    session: ShopSession,
    endpoint: string,
    query: Record<string, string>,
  ): Promise<Payload> {
    return withRetries(async () => {
      const body = await session.request({
        method: 'GET',
        path: `${PATH}/${endpoint}`,
        query,
      });
      return record(body.response);
    }, this.pause);
  }
}

function toItems(offers: SaleOffer[]) {
  const byItem = new Map<string, SaleOffer[]>();
  for (const offer of offers) {
    byItem.set(offer.itemId, [...(byItem.get(offer.itemId) ?? []), offer]);
  }
  return [...byItem].map(([itemId, [first, ...others]]) => ({
    item_id: Number(itemId),
    purchase_limit: first.purchaseLimit,
    ...(first.modelId === null
      ? { item_input_promo_price: first.price, item_stock: first.stock }
      : {
          models: [first, ...others].map((offer) => ({
            model_id: Number(offer.modelId),
            input_promo_price: offer.price,
            stock: offer.stock,
          })),
        }),
  }));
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

function imageUrl(value: unknown) {
  const id = optionalText(value);
  return id && `${IMAGE_URL}/${id}_tn`;
}

function toOffer(
  row: Payload,
  modelId: number | null,
  status: unknown,
  name: string | null,
  itemImage: string | null,
): SaleOffer {
  return {
    itemId: String(integer(row.item_id)),
    modelId: modelId === null ? null : String(modelId),
    itemName: optionalText(row.item_name) ?? name,
    itemImage,
    name: optionalText(row.model_name),
    price: optionalNumber(row.input_promotion_price) ?? 0,
    stock: optionalNumber(row.campaign_stock) ?? 0,
    purchaseLimit: optionalNumber(row.purchase_limit) ?? 0,
    enabled: status === 1,
  };
}
