import { dayOf } from '../../../common/calendar/sao-paulo-calendar';

export const SALE_TYPE = { upcoming: 1, ongoing: 2, ended: 3 } as const;
export const SALE_STATUS = { deleted: 0, enabled: 1 } as const;

export interface FlashSale {
  id: string;
  timeslotId: string;
  status: number;
  type: number;
  startsAt: Date;
  endsAt: Date;
  itemCount: number;
}

export interface SaleOffer {
  itemId: string;
  modelId: string | null;
  itemName: string | null;
  itemImage: string | null;
  name: string | null;
  price: number;
  stock: number;
  purchaseLimit: number;
  enabled: boolean;
}

export function ongoingSale(sales: FlashSale[]): FlashSale | null {
  return sales.find((sale) => sale.type === SALE_TYPE.ongoing) ?? null;
}

export function nextSale(sales: FlashSale[]): FlashSale | null {
  return (
    sales
      .filter((sale) => sale.type === SALE_TYPE.upcoming)
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[0] ?? null
  );
}

export interface RejectedOffer extends SaleOffer {
  reason: string;
}

export function saleOn(sales: FlashSale[], day: string): FlashSale | null {
  return (
    sales.find(
      (sale) =>
        sale.status !== SALE_STATUS.deleted && dayOf(sale.startsAt) === day,
    ) ?? null
  );
}

export function sourceFor(sales: FlashSale[], day: string): FlashSale | null {
  const latest = sales
    .filter(
      (sale) =>
        sale.status !== SALE_STATUS.deleted &&
        sale.itemCount > 0 &&
        dayOf(sale.startsAt) < day,
    )
    .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime())[0];
  return latest?.status === SALE_STATUS.enabled ? latest : null;
}

export function offerKey({
  itemId,
  modelId,
}: Pick<SaleOffer, 'itemId' | 'modelId'>) {
  return `${itemId}:${modelId ?? ''}`;
}

export interface SaleRecord {
  sent: SaleOffer[];
  rejected: RejectedOffer[];
}

export function offersToCopy(source: SaleOffer[], previous: SaleRecord) {
  const enabled = source.filter((offer) => offer.enabled);
  const present = new Set(enabled.map(offerKey));
  const presentItems = new Set(enabled.map((offer) => offer.itemId));
  const sentItems = new Set(previous.sent.map((offer) => offer.itemId));
  const retried = previous.rejected.filter(
    (offer) =>
      !present.has(offerKey(offer)) &&
      (presentItems.has(offer.itemId) || !sentItems.has(offer.itemId)),
  );
  const valid: SaleOffer[] = [];
  const invalid: RejectedOffer[] = [];
  for (const offer of [...enabled, ...retried]) {
    if (offer.price > 0 && offer.stock > 0) valid.push(offer);
    else invalid.push({ ...offer, reason: 'no_price_or_stock' });
  }
  return { valid, invalid };
}

export function confirmed(record: SaleRecord, filled: SaleOffer[]): SaleRecord {
  const present = new Set(
    filled.filter((offer) => offer.enabled).map(offerKey),
  );
  return {
    sent: record.sent.filter((offer) => present.has(offerKey(offer))),
    rejected: [
      ...record.rejected,
      ...record.sent
        .filter((offer) => !present.has(offerKey(offer)))
        .map((offer) => ({ ...offer, reason: 'refused' })),
    ],
  };
}
