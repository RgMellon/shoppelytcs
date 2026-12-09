import { findByName } from './product-match';

export type VariantPick<T> = { variants: T[] } | { error: string };

export function pickVariants<T extends { name: string | null }>(
  variants: T[],
  wanted: unknown,
): VariantPick<T> {
  if (wanted === undefined) return { variants };
  const names = variants.flatMap((variant) =>
    variant.name === null ? [] : [{ variant, name: variant.name }],
  );
  if (typeof wanted !== 'string' || !wanted.trim()) {
    return { error: 'envie em "variant" o nome da variação, em texto' };
  }
  if (!names.length) return { error: 'o produto não tem variações' };
  const found = findByName(names, wanted);
  if (!found.length) {
    return {
      error: `nenhuma variação casa com esse nome; as variações são: ${names.map(({ name }) => name).join(', ')}`,
    };
  }
  return { variants: found.map(({ variant }) => variant) };
}
