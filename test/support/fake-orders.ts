import { type FakeAnswer, type FakeCall, tokens } from './fake-shopee';

export interface FakeItem {
  itemId: number;
  modelId: number | null;
  name?: string;
  quantity: number;
  price?: number;
  promotionType?: string;
}

export interface FakeOrder {
  sn: string;
  status: string;
  createdAt: Date;
  updatedAt?: Date;
  total?: number;
  items: FakeItem[];
}

const seconds = (date: Date) => Math.floor(date.getTime() / 1000);

export const daysAgo = (days: number) =>
  new Date(Math.floor(Date.now() / 1000 - days * 86_400) * 1000);

export class FakeOrders {
  orders: FakeOrder[] = [];
  failing: (call: FakeCall) => boolean = () => false;
  delayMs = 0;

  answer = (call: FakeCall): FakeAnswer => {
    if (call.path.startsWith('/api/v2/auth/')) return tokens(1);
    if (this.failing(call)) return { body: { error: 'error_server' } };
    const respond = (response: object) => ({
      body: { error: '', response },
      delayMs: this.delayMs,
    });
    if (call.path.endsWith('/get_order_list')) {
      const field = call.query.time_range_field;
      const from = Number(call.query.time_from);
      const to = Number(call.query.time_to);
      const matching = this.orders.filter((order) => {
        const time = seconds(
          field === 'update_time' ? updatedAt(order) : order.createdAt,
        );
        return time >= from && time <= to;
      });
      const offset = Number(call.query.cursor || 0);
      const more = offset + 100 < matching.length;
      return respond({
        order_list: matching
          .slice(offset, offset + 100)
          .map((order) => ({ order_sn: order.sn, order_status: order.status })),
        more,
        next_cursor: more ? String(offset + 100) : '',
      });
    }
    const wanted = call.query.order_sn_list.split(',');
    return respond({
      order_list: this.orders
        .filter((order) => wanted.includes(order.sn))
        .map(detail),
    });
  };
}

const updatedAt = (order: FakeOrder) => order.updatedAt ?? order.createdAt;

function detail(order: FakeOrder) {
  return {
    order_sn: order.sn,
    order_status: order.status,
    create_time: seconds(order.createdAt),
    update_time: seconds(updatedAt(order)),
    total_amount: order.total ?? 100,
    buyer_username: 'comprador-secreto',
    item_list: order.items.map((item) => ({
      item_id: item.itemId,
      model_id: item.modelId,
      item_name: item.name ?? 'Vaso',
      model_name: 'Preto',
      model_quantity_purchased: item.quantity,
      model_discounted_price: item.price,
      model_original_price: (item.price ?? 0) + 5,
      promotion_type: item.promotionType ?? '',
      promotion_group_id: 0,
    })),
  };
}
