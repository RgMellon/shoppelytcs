import { ShopeeRequestFailedError } from '../../../../common/errors/shopee.errors';
import { SyncAlreadyRunningError } from '../../../../common/errors/sync.errors';
import { SyncGuard } from '../../../../common/sync/sync-guard';
import type { FlashSale, SaleOffer } from '../../domain/flash-sale';
import type {
  FlashSaleRepository,
  FlashSaleRun,
  Owner,
  RunChanges,
  RunTrigger,
} from '../../domain/flash-sale.repository';
import type { FlashSaleSession, Refusal } from '../../domain/flash-sale.source';
import { RepeatFlashSaleUseCase } from './repeat-flash-sale.use-case';

class Runs implements FlashSaleRepository {
  rows: FlashSaleRun[] = [];

  start(_: Owner, targetDay: string, trigger: RunTrigger) {
    const id = String(this.rows.length);
    this.rows.push({
      id,
      targetDay,
      trigger,
      status: 'running',
      flashSaleId: null,
      sent: [],
      rejected: [],
      errorCode: null,
      createdAt: new Date(),
      finishedAt: null,
    });
    return Promise.resolve(id);
  }
  update(id: string, changes: RunChanges) {
    return Promise.resolve(Object.assign(this.rows[Number(id)], changes));
  }
  unfinishedSaleId(_: Owner, day: string) {
    const row = this.rows.findLast(
      (r) => r.targetDay === day && r.flashSaleId && r.status !== 'created',
    );
    return Promise.resolve(row?.flashSaleId ?? null);
  }
  forgetSale(_: Owner, saleId: string) {
    for (const row of this.rows) {
      if (row.flashSaleId === saleId) row.flashSaleId = null;
    }
    return Promise.resolve();
  }
  wasCreated(_: Owner, day: string) {
    return Promise.resolve(
      this.rows.some((r) => r.targetDay === day && r.status === 'created'),
    );
  }
  recordOf(_: Owner, saleId: string) {
    const row = this.rows.findLast((r) => r.flashSaleId === saleId);
    return Promise.resolve(row ?? { sent: [], rejected: [] });
  }
  isAutomated() {
    return Promise.resolve(false);
  }
  setAutomation() {
    return Promise.resolve();
  }
  enabledUsers() {
    return Promise.resolve([]);
  }
  lastRun() {
    return Promise.resolve(this.rows.at(-1) ?? null);
  }
}

const sale = (
  id: string,
  day: string,
  changes: Partial<FlashSale> = {},
): FlashSale => ({
  id,
  timeslotId: id,
  status: 1,
  type: 3,
  startsAt: new Date(`${day}T03:00:00Z`),
  endsAt: new Date(`${day}T23:00:00Z`),
  itemCount: 1,
  ...changes,
});

const offer = (
  modelId: string,
  changes: Partial<SaleOffer> = {},
): SaleOffer => ({
  itemId: '100',
  modelId,
  itemName: 'Item',
  itemImage: null,
  name: modelId,
  price: 19.9,
  stock: 3,
  purchaseLimit: 0,
  enabled: true,
  ...changes,
});

describe('RepeatFlashSaleUseCase', () => {
  let runs: Runs;
  let sales: FlashSale[];
  let offers: Record<string, SaleOffer[]>;
  let added: { saleId: string; offers: SaleOffer[] }[];
  let deleted: string[];
  let reports: string[];
  let refusals: Refusal[];
  let addError: Error | null;
  let created: number;
  let deleteError: Error | null;

  const session: FlashSaleSession = {
    shopId: 55n,
    sales: () => Promise.resolve(sales),
    offers: (id) => Promise.resolve(offers[id]),
    slotOn: () => Promise.resolve('7'),
    create: () => Promise.resolve(`new-${++created}`),
    add: (saleId, sent) => {
      if (addError) return Promise.reject(addError);
      added.push({ saleId, offers: sent });
      return Promise.resolve(refusals);
    },
    delete: (id) => {
      if (deleteError) return Promise.reject(deleteError);
      return Promise.resolve(void deleted.push(id));
    },
  };

  const useCase = () =>
    new RepeatFlashSaleUseCase(
      { open: () => Promise.resolve(session) },
      runs,
      new SyncGuard(),
      (_, day, code) => reports.push(`${day} ${code}`),
      () => new Date('2026-12-11T13:00:00Z'),
    );

  beforeEach(() => {
    runs = new Runs();
    sales = [sale('1', '2026-12-10'), sale('2', '2026-12-11')];
    offers = {
      '1': [offer('old')],
      '2': [
        offer('a'),
        offer('b', { stock: 5 }),
        offer('off', { enabled: false }),
      ],
    };
    added = [];
    deleted = [];
    reports = [];
    refusals = [];
    addError = null;
    created = 0;
    deleteError = null;
  });

  it('copies the enabled offers of the latest sale', async () => {
    const run = await useCase().execute('ana');

    expect(run).toMatchObject({
      targetDay: '2026-12-12',
      status: 'created',
      flashSaleId: 'new-1',
    });
    expect(added[0].offers).toEqual([offer('a'), offer('b', { stock: 5 })]);
  });

  it('writes nothing when the day already has a sale', async () => {
    sales.push(sale('3', '2026-12-12', { status: 2 }));

    expect((await useCase().execute('ana'))!.status).toBe('already_exists');
    expect(created).toBe(0);
  });

  it('writes nothing when the latest sale was disabled', async () => {
    sales[1] = sale('2', '2026-12-11', { status: 2 });

    expect((await useCase().execute('ana'))!.status).toBe('no_source');
    expect(created).toBe(0);
    expect(reports).toEqual(['2026-12-12 no_source']);
  });

  it('ignores a deleted sale as origin', async () => {
    sales[1] = sale('2', '2026-12-11', { status: 0 });

    await useCase().execute('ana');

    expect(added[0].offers).toEqual([offer('old')]);
  });

  it('keeps the accepted offers and tries the refused one on the next day', async () => {
    refusals = [{ itemId: '100', modelId: 'b', reason: 'out of stock' }];
    const first = await useCase().execute('ana');
    expect(first!.sent).toEqual([offer('a')]);
    expect(first!.rejected).toEqual([
      { ...offer('b', { stock: 5 }), reason: 'out of stock' },
    ]);

    sales = [sale('new-1', '2026-12-11')];
    offers['new-1'] = [offer('a'), offer('b', { enabled: false })];
    refusals = [];
    await useCase().execute('ana');

    expect(added[1].offers.map((o) => o.modelId)).toEqual(['a', 'b']);
  });

  it('leaves out an offer with no price', async () => {
    offers['2'] = [offer('a'), offer('free', { price: 0 })];

    const run = await useCase().execute('ana');

    expect(added[0].offers).toEqual([offer('a')]);
    expect(run!.rejected).toMatchObject([{ modelId: 'free' }]);
  });

  it('deletes its sale when nothing is accepted', async () => {
    refusals = [{ itemId: '100', modelId: null, reason: 'banned' }];

    const run = await useCase().execute('ana');

    expect(run).toMatchObject({
      status: 'failed',
      errorCode: 'no_item_accepted',
      flashSaleId: null,
    });
    expect(deleted).toEqual(['new-1']);
  });

  it('refuses a second run of the same account', async () => {
    const running = useCase();
    const first = running.execute('ana');

    await expect(running.execute('ana')).rejects.toThrow(
      SyncAlreadyRunningError,
    );
    await first;
  });

  const loseReply = async () => {
    addError = new ShopeeRequestFailedError();
    await expect(useCase().execute('ana')).rejects.toThrow();
    addError = null;
  };

  it('fills the sale it had already created', async () => {
    await loseReply();

    const run = await useCase().execute('ana');

    expect(created).toBe(1);
    expect(added[0].saleId).toBe('new-1');
    expect(run!.status).toBe('created');
    expect(deleted).toEqual([]);
  });

  it('records what a sale filled without a reply holds and refused', async () => {
    await loseReply();
    sales.push(sale('new-1', '2026-12-12', { type: 1 }));
    offers['new-1'] = [offer('a')];

    const run = await useCase().execute('ana');

    expect(run!.sent).toEqual([offer('a')]);
    expect(run!.rejected).toMatchObject([{ modelId: 'b' }]);
  });

  it('answers already_exists once a resumed sale was completed', async () => {
    await loseReply();
    await useCase().execute('ana');
    sales.push(sale('new-1', '2026-12-12', { type: 1 }));

    expect((await useCase().execute('ana'))!.status).toBe('already_exists');
  });

  it('does not bring back an item the merchant removed', async () => {
    refusals = [{ itemId: '100', modelId: 'b', reason: 'out of stock' }];
    await useCase().execute('ana');
    sales = [sale('new-1', '2026-12-11')];
    offers['new-1'] = [offer('c', { itemId: '300' })];
    refusals = [];

    await useCase().execute('ana');

    expect(added[1].offers).toEqual([offer('c', { itemId: '300' })]);
  });

  it('deletes its sale when Shopee refuses the whole request', async () => {
    addError = new ShopeeRequestFailedError('error_param');
    await expect(useCase().execute('ana')).rejects.toThrow();
    addError = null;

    await useCase().execute('ana');

    expect(deleted).toEqual(['new-1']);
    expect(added[0].saleId).toBe('new-2');
  });

  it('keeps the id of a sale it could not delete and tries again', async () => {
    refusals = [{ itemId: '100', modelId: null, reason: 'banned' }];
    deleteError = new ShopeeRequestFailedError('error_server');
    await useCase().execute('ana');
    deleteError = null;

    await useCase().execute('ana');

    expect(created).toBe(1);
    expect(deleted).toEqual(['new-1']);
  });

  it('forgets a sale that no longer exists', async () => {
    addError = new ShopeeRequestFailedError('shop_flash_sale_not_exist');
    deleteError = addError;
    await expect(useCase().execute('ana')).rejects.toThrow();
    addError = deleteError = null;

    await useCase().execute('ana');

    expect(added[0].saleId).toBe('new-2');
  });

  it('logs the day and the Shopee code of a failure', async () => {
    addError = new ShopeeRequestFailedError('error_server');

    await expect(useCase().execute('ana')).rejects.toThrow();

    expect(runs.rows[0]).toMatchObject({ errorCode: 'error_server' });
    expect(reports).toEqual(['2026-12-12 error_server']);
  });

  it('does not recreate on schedule a sale it already created', async () => {
    await useCase().execute('ana', 'scheduled');

    expect(await useCase().execute('ana', 'scheduled')).toBeNull();
    expect(created).toBe(1);
  });
});
