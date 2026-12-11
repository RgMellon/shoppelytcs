import type { FlashSaleRepository } from '../../domain/flash-sale.repository';

export class SetFlashSaleAutomationUseCase {
  constructor(private readonly automations: FlashSaleRepository) {}

  async execute(userId: string, enabled: boolean) {
    await this.automations.setAutomation(userId, enabled);
    return { enabled };
  }
}
