export interface OrderOwner {
  userId: string;
  shopId: bigint;
}

export interface OrderItem {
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

export interface Order {
  orderSn: string;
  status: string;
  totalAmount: number | null;
  buyerPaidAmount: number | null;
  payTime: Date | null;
  createTime: Date;
  updateTime: Date;
  items: OrderItem[];
}

export interface DraftItem extends Omit<
  OrderItem,
  'itemId' | 'modelId' | 'quantity' | 'discountedPrice'
> {
  itemId: string | null;
  modelId: string | null | undefined;
  quantity: number | null;
  discountedPrice: number | null;
}

export interface DraftOrder extends Omit<
  Order,
  'status' | 'createTime' | 'updateTime' | 'items'
> {
  status: string | null;
  createTime: Date | null;
  updateTime: Date | null;
  items: DraftItem[] | null;
}

export const NO_MODEL_ID = '0';

const MAX_AMOUNT = 99_999_999.99;
const MAX_QUANTITY = 2_147_483_647;
const MAX_ORDER_SN = 100;
const MAX_STATUS = 50;

export function assembleOrder(draft: DraftOrder): Order | null {
  const { status, createTime, updateTime, items } = draft;
  if (!draft.orderSn || draft.orderSn.length > MAX_ORDER_SN) return null;
  if (!status || status.length > MAX_STATUS) return null;
  if (!createTime || !updateTime || !items?.length) return null;
  if (!fits(draft.totalAmount) || !fits(draft.buyerPaidAmount)) return null;
  const assembled = items.map(assembleItem);
  if (assembled.some((item) => item === null)) return null;
  return {
    ...draft,
    status,
    createTime,
    updateTime,
    items: assembled as OrderItem[],
  };
}

export function replaces(storedUpdateTime: Date | null, incoming: Order) {
  return !storedUpdateTime || incoming.updateTime >= storedUpdateTime;
}

function assembleItem(draft: DraftItem): OrderItem | null {
  const { itemId, modelId, quantity, discountedPrice } = draft;
  if (!itemId || modelId === null) return null;
  if (!Number.isInteger(quantity)) return null;
  if (quantity! <= 0 || quantity! > MAX_QUANTITY) return null;
  if (discountedPrice === null || discountedPrice < 0) return null;
  if (!fits(discountedPrice) || !fits(draft.originalPrice)) return null;
  return {
    ...draft,
    itemId,
    modelId: modelId ?? NO_MODEL_ID,
    quantity: quantity!,
    discountedPrice,
  };
}

function fits(amount: number | null) {
  return amount === null || Math.abs(amount) <= MAX_AMOUNT;
}
