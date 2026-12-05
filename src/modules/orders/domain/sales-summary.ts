import type { Order, OrderItem } from './order';
import { startOfDaysAgo } from '../../../common/calendar/sao-paulo-calendar';
import type { TimeWindow } from './sync-window';

export const SALE_STATUSES = [
  'READY_TO_SHIP',
  'PROCESSED',
  'SHIPPED',
  'TO_CONFIRM_RECEIVE',
  'COMPLETED',
];

export const PERIOD_DAYS = { '7d': 7, '30d': 30, '90d': 90 };

export type Period = keyof typeof PERIOD_DAYS;

export interface SoldLine {
  itemId: string;
  modelId: string;
  itemName: string | null;
  modelName: string | null;
  units: number;
  revenue: number;
  orders: number;
  unpricedUnits: number;
}

export interface SalesTotals {
  totalOrders: number;
  unitsSold: number;
  unpricedUnits: number;
  grossRevenue: number;
  items: SoldLine[];
}

export function periodRange(period: Period, now: Date): TimeWindow {
  return { from: startOfDaysAgo(PERIOD_DAYS[period] - 1, now), to: now };
}

export function unitsOf(order: Order) {
  return order.items.reduce((sum, item) => sum + item.quantity, 0);
}

export function summarize(orders: Order[]): SalesTotals {
  const sales = orders
    .filter((order) => SALE_STATUSES.includes(order.status))
    .sort((a, b) => b.createTime.getTime() - a.createTime.getTime());
  const lines = new Map<string, SoldLine & { orderSns: Set<string> }>();
  for (const order of sales) {
    for (const item of order.items) {
      const key = `${item.itemId}:${item.modelId}`;
      const line = lines.get(key) ?? emptyLine(item);
      lines.set(key, line);
      line.units += item.quantity;
      line.revenue += cents(item.discountedPrice) * item.quantity;
      if (isUnpriced(item)) line.unpricedUnits += item.quantity;
      line.orderSns.add(order.orderSn);
    }
  }
  const sold = [...lines.values()].sort(byRevenue);
  const total = (read: (line: SoldLine) => number) =>
    sold.reduce((sum, line) => sum + read(line), 0);
  return {
    totalOrders: sales.length,
    unitsSold: total((line) => line.units),
    unpricedUnits: total((line) => line.unpricedUnits),
    grossRevenue: total((line) => line.revenue) / 100,
    items: sold.map(({ orderSns, revenue, ...line }) => ({
      ...line,
      revenue: revenue / 100,
      orders: orderSns.size,
    })),
  };
}

function emptyLine({ itemId, modelId, itemName, modelName }: OrderItem) {
  return {
    itemId,
    modelId,
    itemName,
    modelName,
    units: 0,
    revenue: 0,
    orders: 0,
    unpricedUnits: 0,
    orderSns: new Set<string>(),
  };
}

function isUnpriced(item: OrderItem) {
  return item.promotionType === 'bundle_deal' && item.discountedPrice === 0;
}

function cents(amount: number) {
  return Math.round(amount * 100);
}

function byRevenue(a: SoldLine, b: SoldLine) {
  return (
    b.revenue - a.revenue ||
    compareIds(a.itemId, b.itemId) ||
    compareIds(a.modelId, b.modelId)
  );
}

function compareIds(a: string, b: string) {
  return Number(BigInt(a) - BigInt(b));
}
