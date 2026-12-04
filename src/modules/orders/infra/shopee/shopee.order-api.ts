import { ShopeeRequestFailedError } from '../../../../common/errors/shopee.errors';
import type { Pacer } from '../../../../common/shopee/pacer';
import {
  flag,
  optionalNumber,
  optionalText,
  record,
  records,
  text,
  type Payload,
} from '../../../../common/shopee/payload';
import { withRetries } from '../../../../common/shopee/retry';
import type { ShopeeShopGateway } from '../../../shopee.connection/application/shopee-shop.gateway';
import type { DraftItem, DraftOrder } from '../../domain/order';
import type {
  ListPage,
  OrderSession,
  OrderSource,
  TimeField,
} from '../../domain/order.source';
import type { TimeWindow } from '../../domain/sync-window';

const PAGE_SIZE = 100;
const DETAIL_FIELDS = 'item_list,pay_time,total_amount,buyer_paid_amount';

type Gateway = Pick<ShopeeShopGateway, 'session'>;
type ShopSession = Awaited<ReturnType<Gateway['session']>>;

export class ShopeeOrderApi implements OrderSource {
  constructor(
    private readonly gateway: Gateway,
    private readonly pacer: Pick<Pacer, 'wait'>,
    private readonly pause: (ms: number) => Promise<void>,
  ) {}

  async open(userId: string): Promise<OrderSession> {
    const session = await this.gateway.session(userId, () => this.pacer.wait());
    return {
      shopId: session.shopId,
      listPage: (window, field, cursor) =>
        this.listPage(session, window, field, cursor),
      details: (orderSns) => this.details(session, orderSns),
    };
  }

  private async listPage(
    session: ShopSession,
    window: TimeWindow,
    field: TimeField,
    cursor: string,
  ): Promise<ListPage> {
    const response = await this.get(session, 'get_order_list', {
      time_range_field: field,
      time_from: unixSeconds(window.from),
      time_to: unixSeconds(window.to),
      page_size: String(PAGE_SIZE),
      cursor,
      response_optional_fields: 'order_status',
    });
    const more = flag(response.more);
    const orderSns = records(response.order_list).map((order) =>
      text(order.order_sn),
    );
    if (!more) return { orderSns, nextCursor: null };
    const nextCursor = text(response.next_cursor);
    if (nextCursor === cursor) malformed();
    return { orderSns, nextCursor };
  }

  private async details(session: ShopSession, orderSns: string[]) {
    const response = await this.get(session, 'get_order_detail', {
      order_sn_list: orderSns.join(','),
      response_optional_fields: DETAIL_FIELDS,
    });
    const details = new Map<string, DraftOrder>();
    for (const order of records(response.order_list)) {
      const orderSn = optionalText(order.order_sn);
      if (orderSn) details.set(orderSn, toDraft(orderSn, order));
    }
    return details;
  }

  private get(
    session: ShopSession,
    endpoint: string,
    query: Record<string, string>,
  ): Promise<Payload> {
    return withRetries(async () => {
      const body = await session.request({
        method: 'GET',
        path: `/api/v2/order/${endpoint}`,
        query,
      });
      return record(body.response);
    }, this.pause);
  }
}

function toDraft(orderSn: string, order: Payload): DraftOrder {
  return {
    orderSn,
    status: optionalText(order.order_status),
    totalAmount: optionalNumber(order.total_amount),
    buyerPaidAmount: optionalNumber(order.buyer_paid_amount),
    payTime: time(order.pay_time),
    createTime: time(order.create_time),
    updateTime: time(order.update_time),
    items: Array.isArray(order.item_list) ? order.item_list.map(toItem) : null,
  };
}

function toItem(value: unknown): DraftItem {
  const item = (typeof value === 'object' && value ? value : {}) as Payload;
  return {
    itemId: id(item.item_id),
    modelId: item.model_id == null ? undefined : id(item.model_id),
    itemName: optionalText(item.item_name),
    modelName: optionalText(item.model_name)?.slice(0, 255) ?? null,
    quantity: optionalNumber(item.model_quantity_purchased),
    discountedPrice: optionalNumber(item.model_discounted_price),
    originalPrice: optionalNumber(item.model_original_price),
    promotionType: optionalText(item.promotion_type)?.slice(0, 50) ?? null,
    promotionGroupId: item.promotion_group_id
      ? id(item.promotion_group_id)
      : null,
  };
}

function id(value: unknown): string | null {
  return Number.isSafeInteger(value) && (value as number) >= 0
    ? String(value)
    : null;
}

function time(value: unknown): Date | null {
  const seconds = optionalNumber(value);
  return seconds && seconds > 0 ? new Date(seconds * 1000) : null;
}

function unixSeconds(date: Date) {
  return String(Math.floor(date.getTime() / 1000));
}

function malformed(): never {
  throw new ShopeeRequestFailedError('unexpected_response');
}
