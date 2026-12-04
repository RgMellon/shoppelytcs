import type { Order, OrderOwner } from './order';
import type { NewSyncLog, SyncLog, SyncResult } from './sync-log';

export const ORDER_REPOSITORY = Symbol('ORDER_REPOSITORY');

export interface Slice {
  skip: number;
  take: number;
}

export interface OrderRepository {
  saveOrder(owner: OrderOwner, order: Order): Promise<void>;
  findOrder(owner: OrderOwner, orderSn: string): Promise<Order | null>;
  startLog(owner: OrderOwner, log: NewSyncLog): Promise<SyncLog>;
  finishLog(id: string, result: SyncResult): Promise<SyncLog>;
  findLogs(
    owner: OrderOwner,
    page: Slice,
  ): Promise<{ logs: SyncLog[]; total: number }>;
}
