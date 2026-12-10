export function money(amount: number | null) {
  if (amount === null) return null;
  const sign = amount < 0 ? '-' : '';
  return `${sign}R$ ${decimal(Math.abs(amount), 2)}`;
}

export function percentage(value: number | null) {
  return value === null ? null : `${decimal(value, 1)}%`;
}

export function count(value: number | null) {
  return value === null ? null : decimal(value, 0);
}

export function decimal(value: number, places: number) {
  const [whole, fraction] = value.toFixed(places).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return fraction ? `${grouped},${fraction}` : grouped;
}

export function shortDay(day: string) {
  const [, month, date] = day.split('-');
  return `${date}/${month}`;
}

export function fullDay(day: string) {
  return `${shortDay(day)}/${day.slice(0, 4)}`;
}
