import type { ListedVariants, ProductDetail } from './catalog.source';
import { DEFAULT_MODEL_ID, type SyncedProduct } from './product';

export function assembleProduct(
  detail: ProductDetail,
  { variants, options }: ListedVariants,
): SyncedProduct | null {
  const { ownVariant, ...product } = detail;
  if (!detail.hasModel) {
    const only = variants.length ? variants[0] : ownVariant;
    return (
      only && {
        ...product,
        options: [],
        variants: [{ ...only, modelId: DEFAULT_MODEL_ID }],
      }
    );
  }
  const complete = variants.filter((variant) => variant !== null);
  if (!variants.length || complete.length !== variants.length) return null;
  return { ...product, options, variants: complete };
}
