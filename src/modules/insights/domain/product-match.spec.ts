import {
  findByName,
  suggestByWord,
  unwrittenWords,
  wordsOf,
} from './product-match';

const named = (...names: string[]) => names.map((name) => ({ name }));
const namesOf = (found: { name: string }[]) => found.map((item) => item.name);

describe('findByName', () => {
  const shop = named('Escova', 'Escova Dupla', 'Saboneteira XPTÓ');

  it.each([
    ['escova', ['Escova', 'Escova Dupla']],
    ['dupla', ['Escova Dupla']],
    ['escova dupla', ['Escova Dupla']],
    ['SABONETEIRA xpto', ['Saboneteira XPTÓ']],
    ['xpto, saboneteira!', ['Saboneteira XPTÓ']],
    ['saboneteira azul', []],
    ['   ', []],
  ])('matches "%s"', (name, expected) => {
    expect(namesOf(findByName(shop, name))).toEqual(expected);
  });

  it('matches a word in the middle of a name', () => {
    expect(namesOf(findByName(named('Porta-escova 3D'), 'escova'))).toEqual([
      'Porta-escova 3D',
    ]);
  });

  it('keeps two products with the same name apart', () => {
    const twins = [
      { name: 'Saboneteira XPTO', itemId: '1' },
      { name: 'Saboneteira XPTO', itemId: '2' },
    ];
    expect(findByName(twins, 'saboneteira xpto')).toHaveLength(2);
  });

  it('orders by name', () => {
    const found = findByName(named('Vaso B', 'vaso a', 'Vaso C'), 'vaso');
    expect(namesOf(found)).toEqual(['vaso a', 'Vaso B', 'Vaso C']);
  });
});

describe('suggestByWord', () => {
  const shop = named('Escova', 'Saboneteira XPTÓ', 'Vaso');

  it.each([
    ['saboneteira azul', ['Saboneteira XPTÓ']],
    ['escova ou vaso', ['Escova', 'Vaso']],
    ['xyz', []],
  ])('suggests for "%s"', (name, expected) => {
    expect(namesOf(suggestByWord(shop, name))).toEqual(expected);
  });
});

describe('unwrittenWords', () => {
  it.each([
    ['escova', ['como está a escova dupla?'], []],
    ['escova pro', ['como está a escova dupla?'], ['pro']],
    ['escova dupla pro', ['como vai o produto escova dupla?'], ['pro']],
    [
      'saboneteira',
      ['e os gastos?', 'Gastou R$ 5. Produto: Saboneteira XPTÓ'],
      [],
    ],
    ['saboneteira xpto', ['e os gastos?', 'Produto: Saboneteira XPTÓ'], []],
    [
      'saboneteira azul',
      ['e os gastos?', 'Produto: Saboneteira XPTÓ'],
      ['azul'],
    ],
  ])('%s against %j', (name, texts, expected) => {
    expect(unwrittenWords(name, texts)).toEqual(expected);
  });
});

describe('wordsOf', () => {
  it('drops accents, case and punctuation', () => {
    expect(wordsOf('Saboneteira, XPTÓ (3D)')).toEqual([
      'saboneteira',
      'xpto',
      '3d',
    ]);
  });
});
