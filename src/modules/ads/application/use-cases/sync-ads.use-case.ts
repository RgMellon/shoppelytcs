import { DomainError } from '../../../../common/errors/domain.error';
import { ShopeeRequestFailedError } from '../../../../common/errors/shopee.errors';
import { SyncGuard } from '../../../../common/sync/sync-guard';
import type { AdRepository } from '../../domain/ad.repository';
import type { AdSession, AdSource } from '../../domain/ad.source';
import {
  callFailure,
  isRejectedToken,
  type CallFailure,
} from '../../domain/call-failure';
import { jobWindow, manualWindow } from '../../domain/catch-up';
import { daysReadOf } from '../../domain/coverage';
import type { AdOwner, Campaign, ListedCampaign } from '../../domain/campaign';
import { splitDays, type DayWindow } from '../../domain/day-window';
import { readWindow } from '../../domain/performance';
import { daysAtRisk, isStillRequested } from '../../domain/removed-campaign';
import {
  syncStatus,
  type SyncError,
  type SyncLog,
  type SyncTrigger,
} from '../../domain/sync-log';

const BATCH_SIZE = 100;
const CONSECUTIVE_FAILURE_LIMIT = 5;

interface Plan {
  trigger: SyncTrigger;
  window: (finished: SyncLog[]) => DayWindow;
}

interface Walk {
  session: AdSession;
  owner: AdOwner;
  windows: DayWindow[];
  history: SyncLog[];
  found: string[];
  removed: Campaign[];
  settled: Set<string>;
  windowsRead: Map<string, number>;
  withData: Set<string>;
  errors: SyncError[];
  failuresInARow: number;
  cut: boolean;
}

interface Reading<T> {
  read: (ids: string[]) => Promise<T>;
  accept: (ids: string[], value: T) => Promise<void>;
  reject: (id: string, code: string, failure: CallFailure) => void;
}

export class SyncAdsUseCase {
  private readonly guard = new SyncGuard();

  constructor(
    private readonly ads: AdRepository,
    private readonly source: AdSource,
    private readonly now: () => Date = () => new Date(),
  ) {}

  execute(userId: string, days: number) {
    return this.guard.run(userId, async () => {
      const session = await this.source.open(userId);
      return this.sync(userId, session, {
        trigger: 'manual',
        window: (finished) => manualWindow(finished, days, this.now()),
      });
    });
  }

  scheduled(account: AdOwner) {
    const plan: Plan = {
      trigger: 'scheduled',
      window: (finished) => jobWindow(finished, this.now()),
    };
    return this.guard.run(account.userId, async () => {
      let session: AdSession;
      try {
        session = await this.source.open(account.userId);
      } catch (error) {
        await this.recordRefusal(account, plan, error);
        throw error;
      }
      return this.sync(account.userId, session, plan);
    });
  }

  private async recordRefusal(owner: AdOwner, plan: Plan, error: unknown) {
    const window = plan.window(await this.ads.finishedLogs(owner));
    const log = await this.start(owner, plan.trigger, window);
    await this.ads.finishLog(log.id, {
      status: 'failed',
      listingComplete: false,
      campaignIds: [],
      campaignsFound: 0,
      campaignsSynced: 0,
      campaignsFailed: 0,
      errors: [failure(errorCode(error))],
      finishedAt: this.now(),
    });
  }

  private start(owner: AdOwner, trigger: SyncTrigger, window: DayWindow) {
    return this.ads.startLog(owner, { trigger, window, startedAt: this.now() });
  }

  private async sync(userId: string, session: AdSession, plan: Plan) {
    const owner = { userId, shopId: session.shopId };
    const history = await this.ads.finishedLogs(owner);
    const window = plan.window(history);
    const walk: Walk = {
      session,
      owner,
      windows: splitDays(window),
      history,
      found: [],
      removed: [],
      settled: new Set(),
      windowsRead: new Map(),
      withData: new Set(),
      errors: [],
      failuresInARow: 0,
      cut: false,
    };
    const log = await this.start(owner, plan.trigger, window);
    try {
      const campaigns = await this.list(walk);
      await this.remember(walk, campaigns, log.startedAt);
      await this.readSettings(walk);
      for (const window of walk.windows) {
        await this.readListed(walk, window);
        await this.readRemoved(walk, window);
      }
    } catch (error) {
      walk.errors.push(failure(errorCode(error)));
      const finished = await this.finish(log.id, walk, false);
      if (
        error instanceof ShopeeRequestFailedError &&
        !isRejectedToken(error.shopeeError)
      ) {
        return finished;
      }
      throw error;
    }
    return this.finish(log.id, walk, !walk.cut);
  }

  private finish(logId: string, walk: Walk, listingComplete: boolean) {
    const synced = walk.found.filter(
      (id) =>
        walk.settled.has(id) &&
        walk.windowsRead.get(id) === walk.windows.length,
    ).length;
    return this.ads.finishLog(logId, {
      status: syncStatus(walk.withData.size, walk.errors),
      listingComplete,
      campaignIds: [
        ...walk.found,
        ...walk.removed.map((campaign) => campaign.campaignId),
      ],
      campaignsFound: walk.found.length,
      campaignsSynced: synced,
      campaignsFailed: walk.found.length - synced,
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
    return [...campaigns.values()];
  }

  private async remember(
    walk: Walk,
    campaigns: ListedCampaign[],
    startedAt: Date,
  ) {
    walk.found = campaigns.map((campaign) => campaign.campaignId);
    await this.ads.saveListed(walk.owner, campaigns, startedAt);
    await this.ads.markUnlisted(walk.owner, walk.found, startedAt);
    const unlisted = await this.ads.findUnlisted(walk.owner);
    walk.removed = unlisted.filter((campaign) =>
      isStillRequested(campaign, startedAt),
    );
  }

  private readSettings(walk: Walk) {
    return this.inBatches(walk, walk.found, {
      read: (ids) => walk.session.settings(ids),
      accept: async (ids, answer) => {
        for (const id of ids) {
          const settings = answer.find((entry) => entry.campaignId === id);
          if (!settings) {
            this.fail(walk, id, 'settings_missing');
            continue;
          }
          const saved = await this.save(walk, id, null, () =>
            this.ads.saveSettings(walk.owner, settings),
          );
          if (saved) walk.settled.add(id);
        }
      },
      reject: (id, code) => this.fail(walk, id, code),
    });
  }

  private readListed(walk: Walk, window: DayWindow) {
    return this.readPerformance(walk, window, walk.found, (id, code) =>
      this.fail(walk, id, code, window),
    );
  }

  private readRemoved(walk: Walk, window: DayWindow) {
    const ids = walk.removed.map((campaign) => campaign.campaignId);
    return this.readPerformance(walk, window, ids, (id, code, kind) => {
      const campaign = walk.removed.find((entry) => entry.campaignId === id)!;
      const refused = kind === 'refused';
      const read = refused ? daysReadOf(walk.history, id) : undefined;
      for (const stretch of daysAtRisk(campaign, window, read)) {
        this.fail(walk, id, refused ? 'campaign_removed' : code, stretch);
      }
    });
  }

  private readPerformance(
    walk: Walk,
    window: DayWindow,
    campaignIds: string[],
    reject: (id: string, code: string, failure: CallFailure) => void,
  ) {
    return this.inBatches(walk, campaignIds, {
      read: (ids) => walk.session.performance(ids, window),
      accept: async (ids, answer) => {
        for (const id of ids) {
          const days = readWindow(answer.get(id), window);
          if (!days) {
            reject(id, 'invalid_performance', 'unreadable');
            continue;
          }
          const saved = await this.save(walk, id, window, () =>
            this.ads.saveDays(walk.owner, id, days),
          );
          if (!saved) continue;
          walk.withData.add(id);
          walk.windowsRead.set(id, (walk.windowsRead.get(id) ?? 0) + 1);
        }
      },
      reject,
    });
  }

  private async inBatches<T>(walk: Walk, ids: string[], reading: Reading<T>) {
    for (let start = 0; start < ids.length; start += BATCH_SIZE) {
      await this.isolate(walk, ids.slice(start, start + BATCH_SIZE), reading);
    }
  }

  private async isolate<T>(
    walk: Walk,
    ids: string[],
    reading: Reading<T>,
  ): Promise<void> {
    if (walk.cut) return;
    let value: T;
    try {
      value = await reading.read(ids);
    } catch (error) {
      if (
        !(error instanceof ShopeeRequestFailedError) ||
        isRejectedToken(error.shopeeError)
      ) {
        throw error;
      }
      const kind = callFailure(error.shopeeError);
      walk.failuresInARow = kind === 'unanswered' ? walk.failuresInARow + 1 : 0;
      walk.cut = walk.failuresInARow === CONSECUTIVE_FAILURE_LIMIT;
      if (kind === 'refused' && ids.length > 1) {
        const half = Math.ceil(ids.length / 2);
        await this.isolate(walk, ids.slice(0, half), reading);
        await this.isolate(walk, ids.slice(half), reading);
        return;
      }
      for (const id of ids) reading.reject(id, errorCode(error), kind);
      return;
    }
    walk.failuresInARow = 0;
    await reading.accept(ids, value);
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
    walk.errors.push({
      campaignId,
      from: window?.from ?? null,
      to: window?.to ?? null,
      code,
    });
  }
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
