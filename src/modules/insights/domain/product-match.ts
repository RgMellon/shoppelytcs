export function wordsOf(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

export function findByName<T extends { name: string }>(
  products: T[],
  name: string,
): T[] {
  const wanted = wordsOf(name);
  if (!wanted.length) return [];
  return products
    .filter((product) => {
      const have = wordsOf(product.name);
      return wanted.every((word) => have.some((item) => item.includes(word)));
    })
    .sort(byName);
}

export function suggestByWord<T extends { name: string }>(
  products: T[],
  name: string,
): T[] {
  const wanted = wordsOf(name);
  return products
    .filter((product) => {
      const have = wordsOf(product.name);
      return wanted.some((word) => have.some((item) => item.includes(word)));
    })
    .sort(byName);
}

export function unwrittenWords(name: string, texts: string[]): string[] {
  const written = wordsOf(texts.join(' ')).join(' ');
  return wordsOf(name).filter((word) => !written.includes(word));
}

function byName(a: { name: string }, b: { name: string }) {
  return a.name.localeCompare(b.name, 'pt');
}
