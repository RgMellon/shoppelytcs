import type { ProductAnalysis } from '../domain/analysis';

export function withoutVariants({ variants, ...product }: ProductAnalysis) {
  return product;
}
