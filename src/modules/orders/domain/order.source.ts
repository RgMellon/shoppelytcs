import type { DraftOrder } from './order';
import type { TimeWindow } from './sync-window';

export const ORDER_SOURCE = Symbol('ORDER_SOURCE');

export type TimeField = 'create_time' | 'update_time';

export interface ListPage {
  orderSns: string[];
  nextCursor: string | null;
}

export interface OrderSession {
  shopId: bigint;
  listPage(
    window: TimeWindow,
    field: TimeField,
    cursor: string,
  ): Promise<ListPage>;
  details(orderSns: string[]): Promise<Map<string, DraftOrder>>;
}

export interface OrderSource {
  open(userId: string): Promise<OrderSession>;
}
