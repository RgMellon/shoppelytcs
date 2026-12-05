import type { AdSource } from '../../domain/ad.source';

export class GetBalanceUseCase {
  constructor(private readonly source: AdSource) {}

  async execute(userId: string) {
    const session = await this.source.open(userId);
    return session.balance();
  }
}
