import { addDays, dayOf } from '../../../../common/calendar/sao-paulo-calendar';
import { DomainError } from '../../../../common/errors/domain.error';
import { ShopeeRequestFailedError } from '../../../../common/errors/shopee.errors';
import type { SyncGuard } from '../../../../common/sync/sync-guard';
import {
  offerKey,
  offersToCopy,
  type RejectedOffer,
  saleOn,
  type SaleOffer,
  sourceFor,
} from '../../domain/flash-sale';
import type {
  FlashSaleRepository,
  Owner,
  RunChanges,
  RunTrigger,
} from '../../domain/flash-sale.repository';
import type {
  FlashSaleSession,
  FlashSaleSource,
} from '../../domain/flash-sale.source';

export type ReportFailure = (
  userId: string,
  targetDay: string,
  code: string,
) => void;

export class RepeatFlashSaleUseCase {
  constructor(
    private readonly source: FlashSaleSource,
    private readonly runs: FlashSaleRepository,
    private readonly guard: SyncGuard,
    private readonly report: ReportFailure,
    private readonly now: () => Date = () => new Date(),
  ) {}

  execute(userId: string, trigger: RunTrigger = 'manual') {
    const day = addDays(dayOf(this.now()), 1);
    return this.guard.run(userId, async () => {
      try {
        const session = await this.source.open(userId);
        const owner = { userId, shopId: session.shopId };
        if (
          trigger === 'scheduled' &&
          (await this.runs.wasCreated(owner, day))
        ) {
          return null;
        }
        const runId = await this.runs.start(owner, day, trigger);
        const run = await this.attempt(session, owner, day, runId);
        if (run.status === 'failed' || run.status === 'no_source') {
          this.report(userId, day, run.errorCode ?? run.status);
        }
        return run;
      } catch (error) {
        this.report(userId, day, codeOf(error));
        throw error;
      }
    });
  }

  private async attempt(
    session: FlashSaleSession,
    owner: Owner,
    day: string,
    runId: string,
  ) {
    const finish = (changes: RunChanges) =>
      this.runs.update(runId, { ...changes, finishedAt: this.now() });
    try {
      const pending = await this.runs.unfinishedSaleId(owner, day);
      const sales = await session.sales();
      const filled = sales.find(
        (sale) => sale.id === pending && sale.itemCount > 0,
      );
      if (filled) {
        return await finish({ status: 'created', flashSaleId: filled.id });
      }
      if (saleOn(sales, day)) {
        return await finish({ status: 'already_exists' });
      }
      const origin = sourceFor(sales, day);
      const { valid, invalid } = origin
        ? offersToCopy(
            await session.offers(origin.id),
            await this.runs.refusedIn(owner, origin.id),
          )
        : { valid: [], invalid: [] };
      if (!valid.length) {
        return await finish({ status: 'no_source', rejected: invalid });
      }
      let saleId = pending;
      if (!saleId) {
        const slotId = await session.slotOn(day);
        if (!slotId) {
          return await finish({ status: 'failed', errorCode: 'no_slot' });
        }
        saleId = await session.create(slotId);
      }
      await this.runs.update(runId, { flashSaleId: saleId });
      const refused = await this.fill(session, owner, saleId, valid, !!pending);
      const rejected: RejectedOffer[] = [...invalid, ...refused];
      const left = new Set(refused.map(offerKey));
      const sent = valid.filter((offer) => !left.has(offerKey(offer)));
      if (!sent.length) {
        await this.discard(session, owner, saleId);
        return await finish({
          status: 'failed',
          errorCode: 'no_item_accepted',
          flashSaleId: null,
          rejected,
        });
      }
      return await finish({ status: 'created', sent, rejected });
    } catch (error) {
      await finish({ status: 'failed', errorCode: codeOf(error) });
      throw error;
    }
  }

  private async fill(
    session: FlashSaleSession,
    owner: Owner,
    saleId: string,
    offers: SaleOffer[],
    resumed: boolean,
  ): Promise<RejectedOffer[]> {
    try {
      const refusals = await session.add(saleId, offers);
      return offers.flatMap((offer) => {
        const refusal = refusals.find(
          (r) =>
            r.itemId === offer.itemId &&
            (r.modelId === null || r.modelId === offer.modelId),
        );
        return refusal ? [{ ...offer, reason: refusal.reason }] : [];
      });
    } catch (error) {
      if (resumed && answeredByShopee(error)) {
        await this.discard(session, owner, saleId);
      }
      throw error;
    }
  }

  private async discard(
    session: FlashSaleSession,
    owner: Owner,
    saleId: string,
  ) {
    await session.delete(saleId).catch((error) => {
      if (!answeredByShopee(error)) throw error;
    });
    await this.runs.forgetSale(owner, saleId);
  }
}

function answeredByShopee(error: unknown) {
  return (
    error instanceof ShopeeRequestFailedError &&
    !!error.shopeeError &&
    error.shopeeError !== 'unexpected_response'
  );
}

function codeOf(error: unknown) {
  if (error instanceof ShopeeRequestFailedError && error.shopeeError) {
    return error.shopeeError;
  }
  return error instanceof DomainError ? error.code : 'unexpected_error';
}
