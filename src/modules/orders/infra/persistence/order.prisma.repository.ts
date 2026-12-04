import type {
  Order as OrderRow,
  OrderItem as ItemRow,
  OrderSyncLog as LogRow,
} from '@prisma/client';
import type { PrismaService } from '../../../../common/prisma/prisma.service';
import {
  replaces,
  type Order,
  type OrderItem,
  type OrderOwner,
} from '../../domain/order';
import type {
  OrderQuery,
  OrderRepository,
  Slice,
} from '../../domain/order.repository';
import type {
  NewSyncLog,
  SyncError,
  SyncLog,
  SyncResult,
  SyncStatus,
  SyncTrigger,
} from '../../domain/sync-log';
import type { TimeWindow } from '../../domain/sync-window';

const WITH_ITEMS = {
  items: { orderBy: [{ itemId: 'asc' as const }, { modelId: 'asc' as const }] },
};

export class OrderPrismaRepository implements OrderRepository {
  constructor(private readonly prisma: PrismaService) {}

  async saveOrder({ userId, shopId }: OrderOwner, order: Order) {
    const { orderSn, items, ...fields } = order;
    const data = { shopId, ...fields };
    await this.prisma.$transaction(async (tx) => {
      const stored = await tx.order.findUnique({
        where: { userId_orderSn: { userId, orderSn } },
        select: { updateTime: true },
      });
      if (stored && !replaces(stored.updateTime, order)) return;
      const { id: orderId } = await tx.order.upsert({
        where: { userId_orderSn: { userId, orderSn } },
        create: { userId, orderSn, ...data },
        update: data,
      });
      await tx.orderItem.deleteMany({ where: { orderId } });
      await tx.orderItem.createMany({
        data: items.map((item) => toItemRow(orderId, item)),
      });
    });
  }

  async findOrder({ userId, shopId }: OrderOwner, orderSn: string) {
    const row = await this.prisma.order.findFirst({
      where: { userId, shopId, orderSn },
      include: WITH_ITEMS,
    });
    return row && toOrder(row);
  }

  async findOrders(
    { userId, shopId }: OrderOwner,
    { status, createdFrom, createdBefore, skip, take }: OrderQuery,
  ) {
    const where = {
      userId,
      shopId,
      status,
      createTime: { gte: createdFrom, lt: createdBefore },
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: WITH_ITEMS,
        orderBy: [{ createTime: 'desc' }, { orderSn: 'asc' }],
        skip,
        take,
      }),
      this.prisma.order.count({ where }),
    ]);
    return { orders: rows.map(toOrder), total };
  }

  async findCreatedWithin(
    { userId, shopId }: OrderOwner,
    { from, to }: TimeWindow,
    statuses: string[],
  ) {
    const rows = await this.prisma.order.findMany({
      where: {
        userId,
        shopId,
        status: { in: statuses },
        createTime: { gte: from, lte: to },
      },
      include: WITH_ITEMS,
    });
    return rows.map(toOrder);
  }

  async finishedLogs({ userId, shopId }: OrderOwner) {
    const rows = await this.prisma.orderSyncLog.findMany({
      where: { userId, shopId, finishedAt: { not: null } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toLog);
  }

  async startLog({ userId, shopId }: OrderOwner, log: NewSyncLog) {
    const { startedAt, ...fields } = log;
    return toLog(
      await this.prisma.orderSyncLog.create({
        data: { userId, shopId, createdAt: startedAt, ...fields },
      }),
    );
  }

  async findLogs({ userId, shopId }: OrderOwner, { skip, take }: Slice) {
    const where = { userId, shopId };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.orderSyncLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
      this.prisma.orderSyncLog.count({ where }),
    ]);
    return { logs: rows.map(toLog), total };
  }

  async finishLog(id: string, result: SyncResult) {
    return toLog(
      await this.prisma.orderSyncLog.update({
        where: { id },
        data: {
          ...result,
          errors: result.errors.map((error) => ({ ...error })),
        },
      }),
    );
  }
}

function toItemRow(orderId: string, item: OrderItem) {
  const { itemId, modelId, quantity, promotionGroupId, ...fields } = item;
  return {
    orderId,
    itemId: BigInt(itemId),
    modelId: BigInt(modelId),
    qty: quantity,
    promotionGroupId: promotionGroupId ? BigInt(promotionGroupId) : null,
    ...fields,
  };
}

function toOrder(row: OrderRow & { items: ItemRow[] }): Order {
  return {
    orderSn: row.orderSn,
    status: row.status,
    totalAmount: row.totalAmount?.toNumber() ?? null,
    buyerPaidAmount: row.buyerPaidAmount?.toNumber() ?? null,
    payTime: row.payTime,
    createTime: row.createTime,
    updateTime: row.updateTime ?? row.createTime,
    items: row.items.map(toItem),
  };
}

function toItem(row: ItemRow): OrderItem {
  return {
    itemId: row.itemId.toString(),
    modelId: (row.modelId ?? 0n).toString(),
    itemName: row.itemName,
    modelName: row.modelName,
    quantity: row.qty,
    discountedPrice: row.discountedPrice?.toNumber() ?? 0,
    originalPrice: row.originalPrice?.toNumber() ?? null,
    promotionType: row.promotionType,
    promotionGroupId: row.promotionGroupId?.toString() ?? null,
  };
}

function toLog(row: LogRow): SyncLog {
  return {
    id: row.id,
    trigger: row.trigger as SyncTrigger,
    syncedFrom: row.syncedFrom,
    syncedTo: row.syncedTo,
    listingComplete: row.listingComplete,
    ordersFound: row.ordersFound,
    ordersSaved: row.ordersSaved,
    status: row.status as SyncStatus | null,
    errors: row.errors as unknown as SyncError[],
    startedAt: row.createdAt,
    finishedAt: row.finishedAt,
  };
}
