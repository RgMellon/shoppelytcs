import { offsetOf, type PageRequest } from '../../../../common/pagination';
import type { AdRepository } from '../../domain/ad.repository';
import type { SyncLog } from '../../domain/sync-log';
import type { AdAccess } from '../ad-access';

export class ListSyncLogsUseCase {
  constructor(
    private readonly ads: AdRepository,
    private readonly access: AdAccess,
  ) {}

  async execute(userId: string, { page, pageSize }: PageRequest) {
    const owner = await this.access.ownerOf(userId);
    const found = owner
      ? await this.ads.findLogs(owner, {
          skip: offsetOf({ page, pageSize }),
          take: pageSize,
        })
      : { logs: [] as SyncLog[], total: 0 };
    return { items: found.logs, page, pageSize, total: found.total };
  }
}
