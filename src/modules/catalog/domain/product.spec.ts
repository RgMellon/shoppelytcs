import { minPrice, totalStock, type Product, type Variant } from './product';

const variant = (price: number | null, stock: number, isActive = true) =>
  ({
    price,
    stockAvailable: stock,
    stockReserved: 100,
    isActive,
  }) as Variant;

const product = (...variants: Variant[]) => ({ variants }) as Product;

describe('product totals', () => {
  it('takes the lowest price and sums the available stock of active variants', () => {
    const subject = product(
      variant(30, 2),
      variant(20, 3),
      variant(null, 4),
      variant(1, 50, false),
    );
    expect(minPrice(subject)).toBe(20);
    expect(totalStock(subject)).toBe(9);
  });

  it('has no price when no active variant has one', () => {
    expect(
      minPrice(product(variant(null, 1), variant(5, 1, false))),
    ).toBeNull();
  });
});
