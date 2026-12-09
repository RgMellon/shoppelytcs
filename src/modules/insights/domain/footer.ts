import { dayOf } from '../../../common/calendar/sao-paulo-calendar';
import { fullDay, shortDay } from './format';
import type { Period } from './period';

export function footer(answer: {
  periods: Period[];
  missing: string[];
  complete: boolean;
  usedAds: boolean;
  usedMargin: boolean;
  catalogSyncedAt: Date | null;
  product?: string;
}) {
  const lines: string[] = [];
  const { periods, missing, catalogSyncedAt } = answer;
  if (periods.length) {
    const label = periods.length > 1 ? 'Períodos' : 'Período';
    const list = periods
      .map(({ from, to }) => `${shortDay(from)} a ${shortDay(to)}`)
      .join('; ');
    lines.push(`${label}: ${list}.`);
  }
  if (!answer.complete) {
    const why = missing.length ? `: ${missing.join('; ')}` : '';
    lines.push(`Atenção, dados incompletos${why}.`);
  }
  if (answer.usedAds) {
    lines.push(
      'Ressalva: parte das vendas atribuídas talvez acontecesse sem o anúncio.',
    );
  }
  if (answer.usedMargin && catalogSyncedAt) {
    lines.push(
      `Preços e estoque do catálogo de ${fullDay(dayOf(catalogSyncedAt))}.`,
    );
  }
  if (answer.product) lines.push(`Produto: ${answer.product}.`);
  return lines.join('\n');
}
