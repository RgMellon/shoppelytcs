import type { CatalogRepository } from '../../domain/catalog.repository';
import type { CatalogState } from '../../domain/sync-run';
import type { CatalogAccess } from '../catalog-access';

export class GetSyncStatusUseCase {
  constructor(
    private readonly catalog: CatalogRepository,
    private readonly access: CatalogAccess,
  ) {}

  async execute(userId: string): Promise<CatalogState> {
    const owner = await this.access.ownerOf(userId);
    if (!owner) {
      return {
        lastSyncedAt: null,
        lastRun: null,
        totalProducts: 0,
        totalVariants: 0,
      };
    }
    return this.catalog.state(owner);
  }
}
