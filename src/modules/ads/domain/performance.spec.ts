import { daysIn } from './day-window';
import { readWindow, type DraftDay } from './performance';

const window = { from: '2026-11-05', to: '2026-12-04' };

const row = (date: string, rest: Partial<DraftDay> = {}): DraftDay => ({
  date,
  impressions: 0,
  clicks: 0,
  expense: 0,
  directOrders: 0,
  broadOrders: 0,
  directItems: 0,
  broadItems: 0,
  directGmv: 0,
  broadGmv: 0,
  ...rest,
});

const month = () => daysIn(window).map((date) => row(date));

const withFirst = (rest: Partial<DraftDay>) => {
  const rows = month();
  rows[0] = { ...rows[0], ...rest };
  return rows;
};

describe('readWindow', () => {
  it('accepts one row for each day, with nothing spent', () => {
    expect(readWindow(month(), window)).toHaveLength(30);
  });

  it.each([
    ['no answer for the campaign', undefined],
    ['no rows', []],
    ['one day short', month().slice(1)],
    ['a repeated day', withFirst({ date: '2026-12-04' })],
    ['a day outside the window', withFirst({ date: '2026-11-04' })],
    ['an unreadable day', withFirst({ date: null })],
    ['no expense', withFirst({ expense: null })],
    ['negative clicks', withFirst({ clicks: -1 })],
    ['half an order', withFirst({ directOrders: 0.5 })],
    ['a negative sale', withFirst({ broadGmv: -0.01 })],
  ])('refuses %s', (_, rows) => {
    expect(readWindow(rows, window)).toBeNull();
  });
});
