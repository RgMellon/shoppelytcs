import type { Order } from '../../domain/order';

export interface OrderDto {
  orderSn: string;
  status: string;
  totalAmount: number | null;
  buyerPaidAmount: number | null;
  createTime: string;
  payTime: string | null;
  updateTime: string;
  items: OrderDto.Item[];
}

export namespace OrderDto {
  export interface Item {
    itemId: string;
    modelId: string;
    itemName: string | null;
    modelName: string | null;
    quantity: number;
    discountedPrice: number;
    originalPrice: number | null;
    promotionType: string | null;
    promotionGroupId: string | null;
  }

  export function from(order: Order): OrderDto {
    return {
      orderSn: order.orderSn,
      status: order.status,
      totalAmount: order.totalAmount,
      buyerPaidAmount: order.buyerPaidAmount,
      createTime: order.createTime.toISOString(),
      payTime: order.payTime?.toISOString() ?? null,
      updateTime: order.updateTime.toISOString(),
      items: order.items,
    };
  }
}
