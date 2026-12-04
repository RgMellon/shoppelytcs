import type { Order, OrderOwner } from './order';
import type { NewSyncLog, SyncLog, SyncResult } from './sync-log';
import type { TimeWindow } from './sync-window';

export const ORDER_REPOSITORY = Symbol('ORDER_REPOSITORY');

export interface Slice {
  skip: number;
  take: number;
}

export interface OrderQuery extends Slice {
  status?: string;
  createdFrom?: Date;
  createdBefore?: Date;
}

export interface OrderRepository {
  findOrders(
    owner: OrderOwner,
    query: OrderQuery,
  ): Promise<{ orders: Order[]; total: number }>;
  findCreatedWithin(
    owner: OrderOwner,
    window: TimeWindow,
    statuses: string[],
  ): Promise<Order[]>;
  finishedLogs(owner: OrderOwner): Promise<SyncLog[]>;
  saveOrder(owner: OrderOwner, order: Order): Promise<void>;
  findOrder(owner: OrderOwner, orderSn: string): Promise<Order | null>;
  startLog(owner: OrderOwner, log: NewSyncLog): Promise<SyncLog>;
  finishLog(id: string, result: SyncResult): Promise<SyncLog>;
  findLogs(
    owner: OrderOwner,
    page: Slice,
  ): Promise<{ logs: SyncLog[]; total: number }>;
}
