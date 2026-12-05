import type {
  AdCampaign as CampaignRow,
  AdDailyPerformance as DayRow,
  AdSyncLog as LogRow,
} from '@prisma/client';
import type { PrismaService } from '../../../../common/prisma/prisma.service';
import type { AdRepository, Slice } from '../../domain/ad.repository';
import type {
  AdOwner,
  Campaign,
  CampaignSettings,
  ListedCampaign,
} from '../../domain/campaign';
import type { DayWindow } from '../../domain/day-window';
import type { DailyMetrics } from '../../domain/performance';
import type {
  NewSyncLog,
  SyncError,
  SyncLog,
  SyncResult,
  SyncStatus,
  SyncTrigger,
} from '../../domain/sync-log';

export class AdPrismaRepository implements AdRepository {
  constructor(private readonly prisma: PrismaService) {}

  async saveListed(
    { userId, shopId }: AdOwner,
    campaigns: ListedCampaign[],
    listedAt: Date,
  ) {
    await this.prisma.$transaction(
      campaigns.map(({ campaignId, adType }) => {
        const data = {
          shopId,
          adType: adType ?? undefined,
          isListed: true,
          unlistedAt: null,
          syncedAt: listedAt,
        };
        return this.prisma.adCampaign.upsert({
          where: key(userId, campaignId),
          create: { userId, campaignId: BigInt(campaignId), ...data },
          update: data,
        });
      }),
    );
  }

  async markUnlisted(
    { userId, shopId }: AdOwner,
    listedIds: string[],
    unlistedAt: Date,
  ) {
    await this.prisma.adCampaign.updateMany({
      where: {
        userId,
        shopId,
        isListed: true,
        campaignId: { notIn: listedIds.map(BigInt) },
      },
      data: { isListed: false, unlistedAt },
    });
  }

  async findUnlisted({ userId, shopId }: AdOwner) {
    const rows = await this.prisma.adCampaign.findMany({
      where: { userId, shopId, isListed: false },
      orderBy: { campaignId: 'asc' },
    });
    return rows.map(toCampaign);
  }

  async saveSettings({ userId }: AdOwner, settings: CampaignSettings) {
    await this.prisma.adCampaign.update({
      where: key(userId, settings.campaignId),
      data: {
        adName: settings.name ?? undefined,
        adType: settings.adType ?? undefined,
        placement: settings.placement ?? undefined,
        campaignStatus: settings.status ?? undefined,
        itemIds: settings.itemIds?.length
          ? settings.itemIds.map(BigInt)
          : undefined,
        budget: settings.budget ?? undefined,
        startsAt: settings.duration?.startsAt ?? undefined,
        endsAt: settings.duration ? settings.duration.endsAt : undefined,
      },
    });
  }

  async saveDays(
    { userId }: AdOwner,
    campaignId: string,
    days: DailyMetrics[],
  ) {
    const { id: adCampaignId } = await this.prisma.adCampaign.findUniqueOrThrow(
      {
        where: key(userId, campaignId),
        select: { id: true },
      },
    );
    await this.prisma.$transaction(
      days.map((day) => {
        const date = toDate(day.date);
        const data = toDayRow(day);
        return this.prisma.adDailyPerformance.upsert({
          where: { adCampaignId_date: { adCampaignId, date } },
          create: { adCampaignId, date, ...data },
          update: data,
        });
      }),
    );
  }

  async findCampaign({ userId, shopId }: AdOwner, campaignId: string) {
    const row = await this.prisma.adCampaign.findFirst({
      where: { userId, shopId, campaignId: BigInt(campaignId) },
    });
    return row && toCampaign(row);
  }

  async findCampaigns({ userId, shopId }: AdOwner, status?: string) {
    const rows = await this.prisma.adCampaign.findMany({
      where: { userId, shopId, campaignStatus: status },
    });
    return rows.map(toCampaign);
  }

  async findAllDays({ userId, shopId }: AdOwner, { from, to }: DayWindow) {
    const rows = await this.prisma.adDailyPerformance.findMany({
      where: {
        campaign: { userId, shopId },
        date: { gte: toDate(from), lte: toDate(to) },
      },
      include: { campaign: { select: { campaignId: true } } },
    });
    return rows.map((row) => ({
      campaignId: row.campaign.campaignId.toString(),
      ...toMetrics(row),
    }));
  }

  async finishedLogs({ userId, shopId }: AdOwner) {
    const rows = await this.prisma.adSyncLog.findMany({
      where: { userId, shopId, finishedAt: { not: null } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toLog);
  }

  async findDays(
    { userId, shopId }: AdOwner,
    campaignId: string,
    { from, to }: DayWindow,
  ) {
    const rows = await this.prisma.adDailyPerformance.findMany({
      where: {
        campaign: { userId, shopId, campaignId: BigInt(campaignId) },
        date: { gte: toDate(from), lte: toDate(to) },
      },
      orderBy: { date: 'asc' },
    });
    return rows.map(toMetrics);
  }

  async startLog({ userId, shopId }: AdOwner, log: NewSyncLog) {
    return toLog(
      await this.prisma.adSyncLog.create({
        data: {
          userId,
          shopId,
          trigger: log.trigger,
          syncedFrom: toDate(log.window.from),
          syncedTo: toDate(log.window.to),
          createdAt: log.startedAt,
        },
      }),
    );
  }

  async findLogs({ userId, shopId }: AdOwner, { skip, take }: Slice) {
    const where = { userId, shopId };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.adSyncLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
      this.prisma.adSyncLog.count({ where }),
    ]);
    return { logs: rows.map(toLog), total };
  }

  async finishLog(id: string, result: SyncResult) {
    return toLog(
      await this.prisma.adSyncLog.update({
        where: { id },
        data: {
          ...result,
          campaignIds: result.campaignIds.map(BigInt),
          errors: result.errors.map((error) => ({ ...error })),
        },
      }),
    );
  }
}

function key(userId: string, campaignId: string) {
  return { userId_campaignId: { userId, campaignId: BigInt(campaignId) } };
}

function toDate(day: string) {
  return new Date(`${day}T00:00:00Z`);
}

function toDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

function toDayRow(day: DailyMetrics) {
  return {
    impression: day.impressions,
    clicks: day.clicks,
    expense: day.expense,
    directOrder: day.directOrders,
    broadOrder: day.broadOrders,
    directItems: day.directItems,
    broadItems: day.broadItems,
    directGmv: day.directGmv,
    broadGmv: day.broadGmv,
  };
}

function toMetrics(row: DayRow): DailyMetrics {
  return {
    date: toDay(row.date),
    impressions: row.impression,
    clicks: row.clicks,
    expense: row.expense.toNumber(),
    directOrders: row.directOrder,
    broadOrders: row.broadOrder,
    directItems: row.directItems,
    broadItems: row.broadItems,
    directGmv: row.directGmv.toNumber(),
    broadGmv: row.broadGmv.toNumber(),
  };
}

function toCampaign(row: CampaignRow): Campaign {
  return {
    campaignId: row.campaignId.toString(),
    name: row.adName,
    adType: row.adType,
    placement: row.placement,
    status: row.campaignStatus,
    itemIds: row.itemIds.map(String),
    isListed: row.isListed,
    budget: row.budget?.toNumber() ?? null,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    lastListedAt: row.syncedAt,
    unlistedAt: row.unlistedAt,
  };
}

function toLog(row: LogRow): SyncLog {
  return {
    id: row.id,
    trigger: row.trigger as SyncTrigger,
    syncedFrom: toDay(row.syncedFrom),
    syncedTo: toDay(row.syncedTo),
    listingComplete: row.listingComplete,
    campaignIds: row.campaignIds.map(String),
    campaignsFound: row.campaignsFound,
    campaignsSynced: row.campaignsSynced,
    campaignsFailed: row.campaignsFailed,
    status: row.status as SyncStatus | null,
    errors: row.errors as unknown as SyncError[],
    startedAt: row.createdAt,
    finishedAt: row.finishedAt,
  };
}
