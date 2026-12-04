import type { ProductDetail } from './catalog.source';
import {
  DEFAULT_MODEL_ID,
  type SyncedProduct,
  type SyncedVariant,
} from './product';

export function assembleProduct(
  detail: ProductDetail,
  variants: (SyncedVariant | null)[],
): SyncedProduct | null {
  const { ownVariant, ...product } = detail;
  if (!detail.hasModel) {
    const only = variants.length ? variants[0] : ownVariant;
    return (
      only && {
        ...product,
        variants: [{ ...only, modelId: DEFAULT_MODEL_ID }],
      }
    );
  }
  const complete = variants.filter((variant) => variant !== null);
  if (!variants.length || complete.length !== variants.length) return null;
  return { ...product, variants: complete };
}
