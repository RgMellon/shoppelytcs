import { nextSale, ongoingSale } from '../../domain/flash-sale';
import type { FlashSaleRepository } from '../../domain/flash-sale.repository';
import type { FlashSaleSource } from '../../domain/flash-sale.source';

export class GetCurrentFlashSaleUseCase {
  constructor(
    private readonly source: FlashSaleSource,
    private readonly runs: FlashSaleRepository,
  ) {}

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
      automation: { enabled: await this.runs.isAutomated(userId) },
      lastRun: await this.runs.lastRun({ userId, shopId: session.shopId }),
    };
  }
}
