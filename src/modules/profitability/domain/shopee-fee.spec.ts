import { unitFeeCents } from './shopee-fee';

describe('shopee fee of one unit', () => {
  it.each([
    [2090, 868],
    [7999, 2050],
    [8000, 2720],
    [9999, 3000],
    [10000, 3400],
    [19999, 4800],
    [20000, 5400],
    [0, 0],
    [1003, 651],
    [1002, 650],
  ])('of %s cents is %s cents', (price, fee) => {
    expect(unitFeeCents(price)).toBe(fee);
  });
});
