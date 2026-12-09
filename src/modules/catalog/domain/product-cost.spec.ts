import { filamentCost, type ProductCost } from './product-cost';

const cost = (
  filamentGrams: number | null,
  filamentPricePerKg: number | null,
): ProductCost => ({
  filamentGrams,
  filamentPricePerKg,
  energyCost: null,
  packagingCost: null,
  failureReserve: null,
  notes: null,
});

describe('filament cost', () => {
  it.each([
    [35, 68, 2.38],
    [70, 68, 4.76],
    [1, 5, 0.01],
    [1, 4.99, 0],
    [0, 68, 0],
    [null, 68, null],
    [35, null, null],
  ])('of %s g at %s per kilo is %s', (grams, price, expected) => {
    expect(filamentCost(cost(grams, price))).toBe(expected);
  });
});
