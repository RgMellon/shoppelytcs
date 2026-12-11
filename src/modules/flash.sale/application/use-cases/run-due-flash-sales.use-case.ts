import type { FlashSaleRepository } from '../../domain/flash-sale.repository';
import type { RepeatFlashSaleUseCase } from './repeat-flash-sale.use-case';

export class RunDueFlashSalesUseCase {
  private running = false;

  constructor(
    private readonly automations: Pick<FlashSaleRepository, 'enabledUsers'>,
    private readonly repeat: Pick<RepeatFlashSaleUseCase, 'execute'>,
  ) {}

  async execute() {
    if (this.running) return;
    this.running = true;
    try {
      for (const userId of await this.automations.enabledUsers()) {
        await this.repeat.execute(userId, 'scheduled').catch(() => undefined);
      }
    } finally {
      this.running = false;
    }
  }
}
