import type { FlashSale, SaleOffer } from '../../domain/flash-sale';
import type { FlashSaleRun } from '../../domain/flash-sale.repository';

export interface FlashSaleRunDto {
  targetDay: string;
  trigger: string;
  status: string;
  flashSaleId: string | null;
  sentCount: number;
  rejected: FlashSaleRunDto.Rejected[];
  errorCode: string | null;
  createdAt: Date;
}

export namespace FlashSaleRunDto {
  export interface Rejected {
    itemId: string;
    modelId: string | null;
    itemName: string | null;
    name: string | null;
    reason: string;
  }

  export function from(run: FlashSaleRun): FlashSaleRunDto {
    return {
      targetDay: run.targetDay,
      trigger: run.trigger,
      status: run.status,
      flashSaleId: run.flashSaleId,
      sentCount: run.sent.length,
      rejected: run.rejected.map((offer) => ({
        itemId: offer.itemId,
        modelId: offer.modelId,
        itemName: offer.itemName,
        name: offer.name,
        reason: offer.reason,
      })),
      errorCode: run.errorCode,
      createdAt: run.createdAt,
    };
  }
}

export interface CurrentFlashSaleDto {
  current: (CurrentFlashSaleDto.Sale & { offers: SaleOffer[] }) | null;
  next: CurrentFlashSaleDto.Sale | null;
  automation: { enabled: boolean };
  lastRun: FlashSaleRunDto | null;
}

export namespace CurrentFlashSaleDto {
  export interface Sale {
    id: string;
    status: number;
    startsAt: Date;
    endsAt: Date;
  }

  const toSale = ({ id, status, startsAt, endsAt }: FlashSale): Sale => ({
    id,
    status,
    startsAt,
    endsAt,
  });

  export function from(view: {
    current: (FlashSale & { offers: SaleOffer[] }) | null;
    next: FlashSale | null;
    automation: { enabled: boolean };
    lastRun: FlashSaleRun | null;
  }): CurrentFlashSaleDto {
    const { current, next, automation, lastRun } = view;
    return {
      current: current && { ...toSale(current), offers: current.offers },
      next: next && toSale(next),
      automation,
      lastRun: lastRun && FlashSaleRunDto.from(lastRun),
    };
  }
}
