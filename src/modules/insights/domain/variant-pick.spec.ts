import { pickVariants } from './variant-pick';

const variants = [
  { name: 'Preto,01', units: 16 },
  { name: 'Branco,01', units: 4 },
];

describe('pickVariants', () => {
  it('keeps every variant when none is asked for', () => {
    expect(pickVariants(variants, undefined)).toEqual({ variants });
  });

  it.each([
    ['preto', ['Preto,01']],
    ['01', ['Branco,01', 'Preto,01']],
    ['BRANCO', ['Branco,01']],
  ])('picks "%s"', (wanted, expected) => {
    const picked = pickVariants(variants, wanted) as {
      variants: { name: string }[];
    };
    expect(picked.variants.map(({ name }) => name).sort()).toEqual(
      expected.sort(),
    );
  });

  it('lists the names when none matches', () => {
    expect(pickVariants(variants, 'verde')).toEqual({
      error: expect.stringContaining('Preto,01, Branco,01') as string,
    });
  });

  it('says a product without variations has none', () => {
    expect(pickVariants([{ name: null }], 'azul')).toEqual({
      error: 'o produto não tem variações',
    });
  });

  it.each([[''], ['  '], [3], [null]])('refuses %j', (wanted) => {
    expect(pickVariants(variants, wanted)).toHaveProperty('error');
  });
});
