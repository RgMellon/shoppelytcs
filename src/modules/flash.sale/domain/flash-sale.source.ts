import type { FlashSale, SaleOffer } from './flash-sale';

export const FLASH_SALE_SOURCE = Symbol('FLASH_SALE_SOURCE');

export interface FlashSaleSession {
  shopId: bigint;
  sales(): Promise<FlashSale[]>;
  offers(saleId: string): Promise<SaleOffer[]>;
}

export interface FlashSaleSource {
  open(userId: string): Promise<FlashSaleSession>;
}
