import type { ReadProductFiguresUseCase } from '../../../profitability/application/use-cases/read-product-figures.use-case';
import type { Period } from '../../domain/period';
import type { ProductFiguresReader } from '../../domain/product-figures';

export class ProfitabilityProductFiguresReader implements ProductFiguresReader {
  constructor(private readonly figures: ReadProductFiguresUseCase) {}

  product(userId: string, itemId: string, period: Period) {
    return this.figures.product(userId, itemId, period);
  }

  salesAndProfit(userId: string, itemId: string, period: Period) {
    return this.figures.salesAndProfit(userId, itemId, period);
  }
}
