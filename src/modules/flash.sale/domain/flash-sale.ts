export const SALE_TYPE = { upcoming: 1, ongoing: 2, ended: 3 } as const;
export const SALE_STATUS = { deleted: 0, enabled: 1 } as const;

export interface FlashSale {
  id: string;
  timeslotId: string;
  status: number;
  type: number;
  startsAt: Date;
  endsAt: Date;
  itemCount: number;
}

export interface SaleOffer {
  itemId: string;
  modelId: string | null;
  name: string | null;
  price: number;
  stock: number;
  purchaseLimit: number;
  enabled: boolean;
}

export function ongoingSale(sales: FlashSale[]): FlashSale | null {
  return sales.find((sale) => sale.type === SALE_TYPE.ongoing) ?? null;
}

export function nextSale(sales: FlashSale[]): FlashSale | null {
  return (
    sales
      .filter((sale) => sale.type === SALE_TYPE.upcoming)
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[0] ?? null
  );
}
