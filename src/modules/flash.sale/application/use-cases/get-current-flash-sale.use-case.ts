import { nextSale, ongoingSale } from '../../domain/flash-sale';
import type { FlashSaleSource } from '../../domain/flash-sale.source';

export class GetCurrentFlashSaleUseCase {
  constructor(private readonly source: FlashSaleSource) {}

  async execute(userId: string) {
    const session = await this.source.open(userId);
    const sales = await session.sales();
    const current = ongoingSale(sales);
    return {
      current: current && {
        ...current,
        offers: (await session.offers(current.id)).filter(
          (offer) => offer.enabled,
        ),
      },
      next: nextSale(sales),
    };
  }
}
