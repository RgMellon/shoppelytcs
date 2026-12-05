import type { ProductAnalysis } from '../domain/analysis';

export function splitVariants({ variants, ...product }: ProductAnalysis) {
  return { product, variants };
}

export function withoutVariants(analysis: ProductAnalysis) {
  return splitVariants(analysis).product;
}
