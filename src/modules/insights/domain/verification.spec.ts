import { unverifiedNumbers } from './verification';

const RESULTS = [
  {
    units: '20',
    left: 'R$ 8,66',
    margin: '21,0%',
    roas: '3,95',
    loss: '-R$ 5,00',
    revenue: 'R$ 1.234,50',
    name: 'Preto,01',
    days: [{ date: '07/12' }],
    period: { from: '01/12/2026', to: '07/12/2026', days: '7' },
  },
];
const DAYS = ['2026-12-01', '2026-12-07', '2026-12-08'];
const check = (text: string) => unverifiedNumbers(text, RESULTS, DAYS);

describe('unverifiedNumbers', () => {
  it.each([
    'Sobra R$ 8,66 por venda.',
    'Sobra 8,66 reais, margem de 21% e ROAS 3,95.',
    'Teve prejuízo de R$ 5,00.',
    'Receita de R$ 1.234,50 com 20 unidades do Preto,01.',
    'De 01/12 a 07/12/2026 (7 dias), até 7 de dezembro; hoje é 08/12.',
    '1. Vendeu 20 unidades\n2. Sobra R$8,66',
    'Sobra **R$ 8,66**, com margem de _21,0%_ e 20 mais.',
  ])('accepts %j', (text) => {
    expect(check(text)).toEqual([]);
  });

  it.each([
    ['Sobra R$ 9,00.', ['R$ 9,00']],
    ['Vendeu 61 unidades.', ['61']],
    ['Lucrou R$ 20,00.', ['R$ 20,00']],
    ['A margem foi de 20%.', ['20%']],
    ['Vendeu 12 unidades.', ['12']],
    ['Vendeu em 03/11.', ['03', '11']],
    ['Sobram R$ 8,67.', ['R$ 8,67']],
    ['Sobra R$ 8,66 mil.', ['R$ 8,66 mil']],
    ['Sobra R$ 8,66k.', ['R$ 8,66k']],
    ['Lucrou R$ **20,00**.', ['R$ 20,00']],
    ['Lucrou **R$** 20.', ['R$ 20']],
    ['O total vendido foi\n61. Um bom resultado.', ['61']],
  ])('refuses %j', (text, numbers) => {
    expect(check(text)).toEqual(numbers);
  });
});
