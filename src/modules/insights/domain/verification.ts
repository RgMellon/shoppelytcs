import { fullDay, shortDay } from './format';

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

const NUMBER =
  /(R\$\s*-?\s*)?(\d{1,3}(?:\.\d{3})+(?!\d)(?:,\d+)?|\d+(?:[.,]\d+)?)(\s*%)?(\s*(?:mil|milhão|milhões|bilhão|bilhões|k)(?![\p{L}\d]))?/giu;

const SCALES: Record<string, number> = {
  mil: 1e3,
  k: 1e3,
  milhão: 1e6,
  milhões: 1e6,
  bilhão: 1e9,
  bilhões: 1e9,
};

type Kind = 'money' | 'percent' | 'plain';

interface Quoted {
  kind: Kind;
  value: number;
  written: string;
}

export function unverifiedNumbers(
  text: string,
  results: object[],
  days: string[],
): string[] {
  const known = results
    .flatMap(stringsOf)
    .flatMap((value) => numbersIn(withoutDays(value, days)));
  const body = withoutListMarkers(
    withoutDays(text.replace(/[*_`~]/g, ''), days),
  );
  return numbersIn(body)
    .filter(
      (quoted) =>
        !known.some(
          (number) =>
            number.value === quoted.value &&
            (quoted.kind === 'plain' || quoted.kind === number.kind),
        ),
    )
    .map((quoted) => quoted.written);
}

function numbersIn(text: string): Quoted[] {
  return [...text.matchAll(NUMBER)].map(
    ([written, currency, digits, percent, scale]) => {
      const grouped = /^\d{1,3}(\.\d{3})+(,|$)/.test(digits);
      const plain = grouped ? digits.replace(/\./g, '') : digits;
      return {
        kind: currency ? 'money' : percent ? 'percent' : 'plain',
        value:
          Number(plain.replace(',', '.')) *
          (scale ? SCALES[scale.trim().toLowerCase()] : 1),
        written: written.trim(),
      };
    },
  );
}

function withoutListMarkers(text: string) {
  const marker = /^[ \t]*(\d{1,2})[.)](?=\s)/gm;
  let items = 0;
  for (const [, number] of text.matchAll(marker)) {
    if (Number(number) === items + 1) items++;
  }
  if (items < 2) return text;
  let next = 1;
  return text.replace(marker, (line, number) => {
    if (Number(number) !== next) return line;
    next++;
    return '';
  });
}

function withoutDays(text: string, days: string[]) {
  const forms = days.flatMap((day) => {
    const [year, month, date] = day.split('-');
    const named = `${Number(date)}º? de ${MONTHS[Number(month) - 1]}(?: de ${year})?`;
    return [day, fullDay(day), shortDay(day), named];
  });
  if (!forms.length) return text;
  const anyDay = new RegExp(
    `(?<![\\d/,.])(?:${forms.join('|')})(?![\\d/])`,
    'gi',
  );
  return text.replace(anyDay, ' ');
}

function stringsOf(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (!value || typeof value !== 'object') return [];
  return Object.values(value).flatMap(stringsOf);
}
