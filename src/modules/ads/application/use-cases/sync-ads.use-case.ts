import { DomainError } from '../../../../common/errors/domain.error';
import { ShopeeRequestFailedError } from '../../../../common/errors/shopee.errors';
import type { AdRepository } from '../../domain/ad.repository';
import type { AdSession, AdSource } from '../../domain/ad.source';
import type { AdOwner, ListedCampaign } from '../../domain/campaign';
import { lastDays, splitDays, type DayWindow } from '../../domain/day-window';
import { readWindow } from '../../domain/performance';
import {
  syncStatus,
  type SyncError,
  type SyncTrigger,
} from '../../domain/sync-log';

const BATCH_SIZE = 100;

interface Plan {
  trigger: SyncTrigger;
  window: DayWindow;
}

interface Walk {
  session: AdSession;
  owner: AdOwner;
  found: string[];
  failed: Set<string>;
  withData: Set<string>;
  errors: SyncError[];
}

export class SyncAdsUseCase {
  constructor(
    private readonly ads: AdRepository,
    private readonly source: AdSource,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(userId: string, days: number) {
    const session = await this.source.open(userId);
    return this.sync(userId, session, {
      trigger: 'manual',
      window: lastDays(days, this.now()),
    });
  }

  private async sync(userId: string, session: AdSession, plan: Plan) {
    const owner = { userId, shopId: session.shopId };
    const walk: Walk = {
      session,
      owner,
      found: [],
      failed: new Set(),
      withData: new Set(),
      errors: [],
    };
    const log = await this.ads.startLog(owner, {
      trigger: plan.trigger,
      window: plan.window,
      startedAt: this.now(),
    });
    try {
      const campaigns = await this.list(walk);
      await this.ads.saveListed(owner, campaigns, this.now());
      await this.readSettings(walk);
      for (const window of splitDays(plan.window)) {
        await this.readPerformance(walk, window);
      }
    } catch (error) {
      walk.errors.push(failure(errorCode(error)));
      await this.finish(log.id, walk, false);
      throw error;
    }
    return this.finish(log.id, walk, true);
  }

  private finish(logId: string, walk: Walk, listingComplete: boolean) {
    const failed = walk.found.filter((id) => walk.failed.has(id)).length;
    return this.ads.finishLog(logId, {
      status: syncStatus(walk.withData.size, walk.errors),
      listingComplete,
      campaignIds: walk.found,
      campaignsFound: walk.found.length,
      campaignsSynced: listingComplete ? walk.found.length - failed : 0,
      campaignsFailed: listingComplete ? failed : walk.found.length,
      errors: walk.errors,
      finishedAt: this.now(),
    });
  }

  private async list(walk: Walk) {
    const campaigns = new Map<string, ListedCampaign>();
    let offset = 0;
    for (;;) {
      const page = await walk.session.listPage(offset);
      const known = campaigns.size;
      for (const campaign of page.campaigns) {
        campaigns.set(campaign.campaignId, campaign);
      }
      if (!page.hasNextPage) break;
      if (campaigns.size === known) {
        throw new ShopeeRequestFailedError('unexpected_response');
      }
      offset += page.campaigns.length;
    }
    walk.found = [...campaigns.keys()];
    return [...campaigns.values()];
  }

  private async readSettings(walk: Walk) {
    for (const batch of batches(walk.found)) {
      const answer = await this.call(() => walk.session.settings(batch));
      if ('failure' in answer) {
        for (const id of batch) this.fail(walk, id, answer.failure);
        continue;
      }
      for (const id of batch) {
        const settings = answer.value.find((entry) => entry.campaignId === id);
        if (!settings) {
          this.fail(walk, id, 'settings_missing');
          continue;
        }
        await this.save(walk, id, null, () =>
          this.ads.saveSettings(walk.owner, settings),
        );
      }
    }
  }

  private async readPerformance(walk: Walk, window: DayWindow) {
    for (const batch of batches(walk.found)) {
      const answer = await this.call(() =>
        walk.session.performance(batch, window),
      );
      if ('failure' in answer) {
        for (const id of batch) this.fail(walk, id, answer.failure, window);
        continue;
      }
      for (const id of batch) {
        const days = readWindow(answer.value.get(id), window);
        if (!days) {
          this.fail(walk, id, 'invalid_performance', window);
          continue;
        }
        const saved = await this.save(walk, id, window, () =>
          this.ads.saveDays(walk.owner, id, days),
        );
        if (saved) walk.withData.add(id);
      }
    }
  }

  private async save(
    walk: Walk,
    campaignId: string,
    window: DayWindow | null,
    work: () => Promise<void>,
  ) {
    try {
      await work();
      return true;
    } catch {
      this.fail(walk, campaignId, 'save_failed', window);
      return false;
    }
  }

  private fail(
    walk: Walk,
    campaignId: string,
    code: string,
    window: DayWindow | null = null,
  ) {
    walk.failed.add(campaignId);
    walk.errors.push({
      campaignId,
      from: window?.from ?? null,
      to: window?.to ?? null,
      code,
    });
  }

  private async call<T>(
    work: () => Promise<T>,
  ): Promise<{ value: T } | { failure: string }> {
    try {
      return { value: await work() };
    } catch (error) {
      if (!(error instanceof ShopeeRequestFailedError)) throw error;
      return { failure: errorCode(error) };
    }
  }
}

function batches(ids: string[]) {
  const result: string[][] = [];
  for (let start = 0; start < ids.length; start += BATCH_SIZE) {
    result.push(ids.slice(start, start + BATCH_SIZE));
  }
  return result;
}

function failure(code: string): SyncError {
  return { campaignId: null, from: null, to: null, code };
}

function errorCode(error: unknown) {
  if (error instanceof ShopeeRequestFailedError) {
    return error.shopeeError ?? 'no_response';
  }
  return error instanceof DomainError ? error.code : 'internal_error';
}
