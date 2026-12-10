export function wordsOf(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

const CONNECTORS = new Set([
  'com',
  'da',
  'das',
  'de',
  'do',
  'dos',
  'em',
  'para',
  'pra',
]);

const PLURALS: [RegExp, string][] = [
  [/oes$/, 'ao'],
  [/(?<=..)ais$/, 'al'],
  [/ns$/, 'm'],
  [/(?<=[rz])es$/, ''],
  [/s$/, ''],
];

function singular(word: string) {
  if (word.length <= 3) return word;
  const rule = PLURALS.find(([ending]) => ending.test(word));
  return rule ? word.replace(...rule) : word;
}

function termsOf(text: string) {
  return wordsOf(text)
    .filter((word) => !CONNECTORS.has(word))
    .map(singular);
}

function hits(productName: string, terms: string[]) {
  const have = wordsOf(productName).map(singular);
  return terms.filter((term) => have.some((word) => word.includes(term)))
    .length;
}

export function findByName<T extends { name: string }>(
  products: T[],
  name: string,
): T[] {
  const terms = termsOf(name);
  if (!terms.length) return [];
  return products
    .filter((product) => hits(product.name, terms) === terms.length)
    .sort(byName);
}

export function suggestByWord<T extends { name: string }>(
  products: T[],
  name: string,
): T[] {
  const terms = termsOf(name);
  return products
    .map((product) => ({ product, score: hits(product.name, terms) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || byName(a.product, b.product))
    .map(({ product }) => product);
}

export function unwrittenWords(name: string, texts: string[]): string[] {
  const written = new Set(termsOf(texts.join(' ')));
  return wordsOf(name).filter(
    (word) => !CONNECTORS.has(word) && !written.has(singular(word)),
  );
}

function byName(a: { name: string }, b: { name: string }) {
  return a.name.localeCompare(b.name, 'pt');
}
