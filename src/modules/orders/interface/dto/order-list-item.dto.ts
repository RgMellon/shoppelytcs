import type { Order } from '../../domain/order';
import { unitsOf } from '../../domain/sales-summary';

export interface OrderListItemDto {
  orderSn: string;
  status: string;
  totalAmount: number | null;
  buyerPaidAmount: number | null;
  createTime: string;
  payTime: string | null;
  updateTime: string;
  units: number;
}

export namespace OrderListItemDto {
  export function from(order: Order): OrderListItemDto {
    return {
      orderSn: order.orderSn,
      status: order.status,
      totalAmount: order.totalAmount,
      buyerPaidAmount: order.buyerPaidAmount,
      createTime: order.createTime.toISOString(),
      payTime: order.payTime?.toISOString() ?? null,
      updateTime: order.updateTime.toISOString(),
      units: unitsOf(order),
    };
  }
}
