import {
  adDay,
  campaign,
  COST,
  noonBack,
  NOW,
  product,
  sale,
  shop,
  variant,
} from '../../../../test/support/profitability-data';
import { findProduct } from './analysis';
import type { Period } from './period';
import type { ShopData } from './shop-data';

const diagnoses = (data: ShopData, period: Period = '30d') =>
  findProduct(data, '100', period, NOW).product!.diagnoses;
const codes = (data: ShopData, period?: Period) =>
  diagnoses(data, period).map((d) => d.code);

const spending = (
  expense: number,
  directGmv = expense * 10,
  directOrders = 1,
) => campaign({ days: [adDay(2, { expense, directGmv, directOrders })] });

describe('diagnoses', () => {
  it('finds nothing wrong in a healthy product', () => {
    expect(diagnoses(shop())).toEqual([]);
  });

  it.each([
    [280, false],
    [280.01, true],
  ])(
    'flags ads of %s against a contribution of 280: %s',
    (expense, flagged) => {
      expect(
        codes(shop({ campaigns: [spending(expense)] })).includes(
          'ads_over_margin',
        ),
      ).toBe(flagged);
    },
  );

  it('does not blame ads that were never spent', () => {
    const data = shop({ items: [sale({ price: 5 })], campaigns: [] });

    expect(codes(data)).toEqual(['selling_at_loss']);
  });

  it.each([
    [150, true],
    [178.57, true],
    [178.58, false],
    [200, false],
  ])('compares a direct GMV of %s with break even 1.7857', (gmv, flagged) => {
    expect(
      codes(shop({ campaigns: [spending(100, gmv)] })).includes(
        'roas_below_break_even',
      ),
    ).toBe(flagged);
  });

  it('has no break even when production already loses', () => {
    const data = shop({
      items: [sale({ price: 5 })],
      campaigns: [spending(1, 1000)],
    });

    expect(codes(data)).toEqual([
      'selling_at_loss',
      'ads_over_margin',
      'roas_below_break_even',
    ]);
  });

  it('flags a running campaign that spends without a direct order', () => {
    const data = shop({ campaigns: [spending(10, 0, 0)] });

    expect(diagnoses(data)[0]).toEqual({
      code: 'ads_not_converting',
      severity: 'critical',
      diagnosis: 'Campanha gastando sem converter',
      recommendation: 'Pause o anúncio deste produto',
    });
  });

  it('does not ask to pause what is already stopped', () => {
    const stopped = { ...spending(10, 0, 0), isRunning: false };

    expect(codes(shop({ campaigns: [stopped] }))).not.toContain(
      'ads_not_converting',
    );
  });

  it('looks at the last 30 days for no conversion whatever the period', () => {
    const data = shop({
      campaigns: [
        campaign({
          days: [adDay(20, { expense: 10, directGmv: 0, directOrders: 0 })],
        }),
      ],
    });

    expect(codes(data, '7d')).toContain('ads_not_converting');
  });

  it('flags a sale at a loss', () => {
    expect(codes(shop({ items: [sale({ price: 5 })], campaigns: [] }))).toEqual(
      ['selling_at_loss'],
    );
  });

  describe('positive trend', () => {
    const margin40 = (recentGmv: number, recent = 40) =>
      shop({
        campaigns: [
          campaign({
            days: [
              adDay(2, { expense: recent, directGmv: recentGmv }),
              adDay(20, { expense: 80 - recent, directGmv: 80 }),
            ],
          }),
        ],
      });

    it('shows at exactly 40% of margin with a rising ROAS', () => {
      expect(codes(margin40(100))).toEqual(['positive_trend']);
    });

    it('does not show with the same ROAS or a week without spend', () => {
      expect(codes(margin40(80))).toEqual([]);
      expect(codes(margin40(0, 0))).not.toContain('positive_trend');
    });

    it('does not show below 40% of margin', () => {
      const data = margin40(100);
      data.ads.campaigns[0].days[0].expense = 40.01;

      expect(codes(data)).toEqual([]);
    });
  });

  describe('stale stock', () => {
    const idle = (over = {}) =>
      shop({ products: [product(over)], items: [], campaigns: [] });

    it('flags an active product with stock and no sale in 30 days', () => {
      expect(codes(idle())).toEqual(['stale_stock']);
    });

    it('looks at 30 days even for a shorter period', () => {
      const data = shop({
        items: [sale({ soldAt: noonBack(20) })],
        campaigns: [],
      });

      expect(codes(data, '7d')).toEqual([]);
    });

    it.each([
      ['inactive', { isActive: false }],
      ['synced 8 days ago', { syncedAt: noonBack(8) }],
      ['without stock', { variants: [variant({ stockAvailable: 0 })] }],
    ])('stays quiet when %s', (_, over) => {
      expect(codes(idle(over))).toEqual([]);
    });

    it('counts a unit sold at zero as a sale', () => {
      const data = shop({ items: [sale({ price: 0 })], campaigns: [] });

      expect(codes(data)).toEqual([]);
    });
  });

  describe('with incomplete data', () => {
    it.each<[string, (data: ShopData) => void]>([
      ['a pending order', (d) => (d.sales.failedOrders = 1)],
      ['a missing ad day', (d) => d.ads.coveredDays.splice(3, 1)],
      [
        'spend of unknown owner',
        (d) =>
          d.ads.campaigns.push(
            campaign({ campaignId: '9', itemIds: [], hasUnknownItems: true }),
          ),
      ],
    ])('drops the three that need it all, after %s', (_, damage) => {
      const idle = shop({ items: [], campaigns: [spending(10, 0, 0)] });
      expect(codes(idle)).toEqual([
        'ads_not_converting',
        'ads_over_margin',
        'stale_stock',
      ]);

      damage(idle);

      expect(codes(idle)).toEqual(['ads_over_margin']);
    });

    it('does not ask to pause a campaign whose status was not re-read', () => {
      const data = shop({
        campaigns: [{ ...spending(15, 0, 0), hasUnreadSettings: true }],
      });

      expect(codes(data)).not.toContain('ads_not_converting');
    });

    it('drops them when only the 30 days are incomplete', () => {
      const data = shop({ items: [], campaigns: [spending(10, 0, 0)] });
      data.ads.coveredDays.splice(20, 1);

      expect(codes(data, '7d')).toEqual(['ads_over_margin']);
    });

    it('keeps the loss', () => {
      const data = shop({ items: [sale({ price: 5 })], campaigns: [] });
      data.sales.failedOrders = 1;

      expect(codes(data)).toEqual(['selling_at_loss']);
    });
  });

  it('asks for the cost and says nothing that depends on it', () => {
    const data = shop({
      products: [product({ variants: [variant({ cost: null })] })],
    });

    expect(diagnoses(data)).toEqual([
      {
        code: 'missing_cost',
        severity: 'warning',
        diagnosis: 'Custo de produção não cadastrado',
        recommendation: 'Cadastre os custos para habilitar a análise',
      },
    ]);
  });

  it('says when the missing cost cannot be registered yet', () => {
    const data = shop({
      products: [product({ variants: [variant({ cost: COST })] })],
      items: [sale({ modelId: '987' })],
      campaigns: [],
    });

    expect(diagnoses(data)[0].recommendation).toBe(
      'Sincronize o catálogo; se a variação não existe mais na Shopee, o custo não pode ser cadastrado',
    );
  });

  it('orders critical before warning before info', () => {
    const data = shop({
      items: [sale({ price: 5 })],
      campaigns: [spending(10, 0, 0)],
    });

    expect(diagnoses(data).map((d) => d.severity)).toEqual([
      'critical',
      'critical',
      'warning',
      'warning',
    ]);
  });
});
