import type { FlashSale, SaleOffer } from './flash-sale';

export const FLASH_SALE_SOURCE = Symbol('FLASH_SALE_SOURCE');

export interface Refusal {
  itemId: string;
  modelId: string | null;
  reason: string;
}

export interface FlashSaleSession {
  shopId: bigint;
  sales(): Promise<FlashSale[]>;
  offers(saleId: string): Promise<SaleOffer[]>;
  slotOn(day: string): Promise<string | null>;
  create(slotId: string): Promise<string>;
  add(saleId: string, offers: SaleOffer[]): Promise<Refusal[]>;
  delete(saleId: string): Promise<void>;
}

export interface FlashSaleSource {
  open(userId: string): Promise<FlashSaleSession>;
}
