import type { Prisma, FlashSaleRun as Row } from '@prisma/client';
import type { PrismaService } from '../../../../common/prisma/prisma.service';
import type {
  RejectedOffer,
  SaleOffer,
  SaleRecord,
} from '../../domain/flash-sale';
import type {
  FlashSaleRepository,
  FlashSaleRun,
  Owner,
  RunChanges,
  RunStatus,
  RunTrigger,
} from '../../domain/flash-sale.repository';

export class FlashSalePrismaRepository implements FlashSaleRepository {
  constructor(private readonly prisma: PrismaService) {}

  async start(owner: Owner, targetDay: string, trigger: RunTrigger) {
    const { id } = await this.prisma.flashSaleRun.create({
      data: { ...owner, targetDay, trigger, status: 'running' },
    });
    return id;
  }

  async update(id: string, { sent, rejected, ...changes }: RunChanges) {
    return toRun(
      await this.prisma.flashSaleRun.update({
        where: { id },
        data: {
          ...changes,
          sent: sent as unknown as Prisma.InputJsonValue,
          rejected: rejected as unknown as Prisma.InputJsonValue,
        },
      }),
    );
  }

  async unfinishedSaleId(owner: Owner, targetDay: string) {
    const row = await this.prisma.flashSaleRun.findFirst({
      where: {
        ...owner,
        targetDay,
        flashSaleId: { not: null },
        status: { not: 'created' },
      },
      orderBy: { createdAt: 'desc' },
    });
    return row?.flashSaleId ?? null;
  }

  async forgetSale(owner: Owner, flashSaleId: string) {
    await this.prisma.flashSaleRun.updateMany({
      where: { ...owner, flashSaleId },
      data: { flashSaleId: null },
    });
  }

  async wasCreated(owner: Owner, targetDay: string) {
    const count = await this.prisma.flashSaleRun.count({
      where: { ...owner, targetDay, status: 'created' },
    });
    return count > 0;
  }

  async recordOf(owner: Owner, flashSaleId: string): Promise<SaleRecord> {
    const row = await this.prisma.flashSaleRun.findFirst({
      where: { ...owner, flashSaleId },
      orderBy: { createdAt: 'desc' },
    });
    return row ? toRun(row) : { sent: [], rejected: [] };
  }

  async lastRun(owner: Owner) {
    const row = await this.prisma.flashSaleRun.findFirst({
      where: owner,
      orderBy: { createdAt: 'desc' },
    });
    return row && toRun(row);
  }

  async isAutomated(userId: string) {
    const row = await this.prisma.flashSaleAutomation.findUnique({
      where: { userId },
    });
    return row?.enabled ?? false;
  }

  async setAutomation(userId: string, enabled: boolean) {
    await this.prisma.flashSaleAutomation.upsert({
      where: { userId },
      create: { userId, enabled },
      update: { enabled },
    });
  }

  async enabledUsers() {
    const rows = await this.prisma.flashSaleAutomation.findMany({
      where: { enabled: true },
      select: { userId: true },
    });
    return rows.map((row) => row.userId);
  }
}

function toRun(row: Row): FlashSaleRun {
  return {
    id: row.id,
    targetDay: row.targetDay,
    trigger: row.trigger as RunTrigger,
    status: row.status as RunStatus,
    flashSaleId: row.flashSaleId,
    sent: row.sent as unknown as SaleOffer[],
    rejected: row.rejected as unknown as RejectedOffer[],
    errorCode: row.errorCode,
    createdAt: row.createdAt,
    finishedAt: row.finishedAt,
  };
}
