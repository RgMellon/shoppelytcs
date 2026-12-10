import { cents, sum } from './money';
import { instantsOf } from './period';
import { unitFeeCents } from './shopee-fee';
import type { CatalogProduct, DayRange, SoldItem } from './shop-data';

export interface VariantSales {
  modelId: string;
  name: string | null;
  units: number;
  revenueCents: number;
  freeUnits: number;
  feeCents: number;
}

export function soldWithin(items: SoldItem[], window: DayRange) {
  const { from, to } = instantsOf(window);
  return items.filter((item) => item.soldAt >= from && item.soldAt <= to);
}

export function variantSales(
  product: CatalogProduct | undefined,
  items: SoldItem[],
): VariantSales[] {
  const byModel = new Map<string, SoldItem[]>();
  for (const item of items) {
    const modelId = product?.singleModelId ?? item.modelId;
    byModel.set(modelId, [...(byModel.get(modelId) ?? []), item]);
  }
  return [...byModel].map(([modelId, own]) => {
    const priced = own.filter((item) => item.price > 0);
    const free = own.filter((item) => item.price === 0);
    return {
      modelId,
      name: own[0].modelName,
      units: sum(priced, (item) => item.quantity),
      revenueCents: sum(priced, (item) => cents(item.price) * item.quantity),
      freeUnits: sum(free, (item) => item.quantity),
      feeCents: sum(
        priced,
        (item) => unitFeeCents(cents(item.price)) * item.quantity,
      ),
    };
  });
}
