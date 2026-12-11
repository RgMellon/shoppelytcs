import type { RejectedOffer, SaleOffer, SaleRecord } from './flash-sale';

export const FLASH_SALE_REPOSITORY = Symbol('FLASH_SALE_REPOSITORY');

export type RunTrigger = 'manual' | 'scheduled';

export type RunStatus =
  'running' | 'created' | 'already_exists' | 'no_source' | 'failed';

export interface Owner {
  userId: string;
  shopId: bigint;
}

export interface FlashSaleRun {
  id: string;
  targetDay: string;
  trigger: RunTrigger;
  status: RunStatus;
  flashSaleId: string | null;
  sent: SaleOffer[];
  rejected: RejectedOffer[];
  errorCode: string | null;
  createdAt: Date;
  finishedAt: Date | null;
}

export type RunChanges = Partial<
  Pick<
    FlashSaleRun,
    'status' | 'flashSaleId' | 'sent' | 'rejected' | 'errorCode' | 'finishedAt'
  >
>;

export interface FlashSaleRepository {
  start(owner: Owner, targetDay: string, trigger: RunTrigger): Promise<string>;
  update(runId: string, changes: RunChanges): Promise<FlashSaleRun>;
  unfinishedSaleId(owner: Owner, targetDay: string): Promise<string | null>;
  forgetSale(owner: Owner, flashSaleId: string): Promise<void>;
  wasCreated(owner: Owner, targetDay: string): Promise<boolean>;
  recordOf(owner: Owner, flashSaleId: string): Promise<SaleRecord>;
  lastRun(owner: Owner): Promise<FlashSaleRun | null>;
  isAutomated(userId: string): Promise<boolean>;
  setAutomation(userId: string, enabled: boolean): Promise<void>;
  enabledUsers(): Promise<string[]>;
}
