import {
  blockSignals,
  bySeverity,
  keywordMatches,
  listingSignals,
  marketSignals,
  type MarketFigures,
  shopSignals,
  type CategoryAttribute,
  type Listing,
  type ListingVariant,
  type Signal,
  type ShopMetric,
  type SuggestedKeyword,
} from './listing-diagnosis';

const violation = (item_status: string, deboost = false) => ({
  item_id: 1,
  item_name: 'Saboneteira',
  item_status,
  deboost,
});

const statusOf = (signals: Signal[], code: string) =>
  signals.find((signal) => signal.code === code)?.status;

describe('blockSignals', () => {
  it.each([
    ['BANNED', 'problem'],
    ['SHOPEE_DELETE', 'problem'],
    ['REVIEWING', 'attention'],
    ['UNLIST', 'attention'],
    ['SELLER_DELETE', 'attention'],
    ['NORMAL', 'ok'],
    ['SOMETHING_NEW', 'attention'],
  ])('reads %s as %s', (status, expected) => {
    expect(statusOf(blockSignals(violation(status)), 'item_status')).toBe(
      expected,
    );
  });

  it('passes on every field Shopee sends but the id and name', () => {
    const [status, deboost] = blockSignals({
      ...violation('BANNED', true),
      reason: 'prohibited',
    });

    const value = {
      item_status: 'BANNED',
      deboost: true,
      reason: 'prohibited',
    };
    expect(status).toEqual({
      pillar: 'block',
      code: 'item_status',
      status: 'problem',
      source: 'shopee',
      value,
      reference: null,
    });
    expect(deboost).toMatchObject({
      status: 'problem',
      source: 'shopee',
      value,
    });
  });

  it('reads deboost false as ok', () => {
    expect(statusOf(blockSignals(violation('NORMAL')), 'deboost')).toBe('ok');
  });
});

describe('shopSignals', () => {
  const metric = (
    name: string,
    current: number | null,
    value: number,
    comparator: string,
  ): ShopMetric => ({ name, current, target: { value, comparator } });

  it.each([
    [metric('late_shipment_rate', 6, 5, '<'), 'problem'],
    [metric('late_shipment_rate', 5, 5, '<'), 'problem'],
    [metric('late_shipment_rate', 4.9, 5, '<'), 'ok'],
    [metric('response_rate', 60, 60, '>='), 'ok'],
    [metric('response_rate', 59.9, 60, '>='), 'problem'],
    [metric('pre_order_listing_rate', 20, 20, '<='), 'ok'],
    [metric('pre_order_listing_rate', 20.1, 20, '<='), 'problem'],
  ])('compares %o as %s', (input, expected) => {
    expect(shopSignals([input])).toEqual([
      {
        pillar: 'shop',
        code: input.name,
        status: expected,
        source: 'shopee',
        value: input.current,
        reference: input.target,
      },
    ]);
  });

  it('leaves out a metric with no current period', () => {
    expect(shopSignals([metric('shop_rating', null, 4.5, '>=')])).toEqual([]);
  });

  it('marks an unread shop health as not enough data', () => {
    expect(shopSignals(null)).toEqual([
      expect.objectContaining({
        pillar: 'shop',
        code: 'shop_performance',
        status: 'not_enough_data',
      }),
    ]);
  });
});

describe('bySeverity', () => {
  it('puts problems first, then attention, not enough data and ok', () => {
    const signal = (code: string, status: Signal['status']): Signal => ({
      pillar: 'shop',
      code,
      status,
      source: 'shopee',
      value: null,
      reference: null,
    });

    const sorted = bySeverity([
      signal('a', 'ok'),
      signal('b', 'not_enough_data'),
      signal('c', 'attention'),
      signal('d', 'problem'),
      signal('e', 'problem'),
    ]);

    expect(sorted.map((s) => s.code)).toEqual(['d', 'e', 'c', 'b', 'a']);
  });
});

describe('keywordMatches', () => {
  const keyword = (
    text: string,
    searchVolume: number,
    qualityScore = 10,
  ): SuggestedKeyword => ({ keyword: text, searchVolume, qualityScore });
  const title =
    'Saboneteira Porta Sabonete em Barra para Banheiro Lavabo Pia | Organizador com Drenagem';

  it('takes the 5 biggest volumes among quality score 8 or more', () => {
    const matches = keywordMatches(title, [
      keyword('a', 10),
      keyword('b', 60),
      keyword('c', 50),
      keyword('d', 40),
      keyword('e', 30),
      keyword('f', 20),
      keyword('ruim', 1000, 7),
      keyword('limite', 5, 8),
    ]);

    expect(matches.map((match) => match.keyword)).toEqual([
      'b',
      'c',
      'd',
      'e',
      'f',
    ]);
  });

  it('finds a term only when all its words are in the title', () => {
    const [both, missing] = keywordMatches(title, [
      keyword('saboneteira banheiro', 2),
      keyword('saboneteira inox', 1),
    ]);

    expect(both).toEqual({
      keyword: 'saboneteira banheiro',
      searchVolume: 2,
      inTitle: true,
      inFirst45: true,
    });
    expect(missing).toMatchObject({ inTitle: false, inFirst45: false });
  });

  it('ignores accents and case', () => {
    const [match] = keywordMatches('PORTA SABÃO de Banheiro', [
      keyword('porta sabao banheiro', 1),
    ]);

    expect(match).toMatchObject({ inTitle: true, inFirst45: true });
  });

  it('counts the position from the start of the first word of the term', () => {
    const at = (position: number) => `${'x'.repeat(position - 1)} pia`;

    const [inside] = keywordMatches(at(44), [keyword('pia', 1)]);
    const [outside] = keywordMatches(at(45), [keyword('pia', 1)]);

    expect(inside).toMatchObject({ inTitle: true, inFirst45: true });
    expect(outside).toMatchObject({ inTitle: true, inFirst45: false });
  });

  it('matches whole words, not part of a word', () => {
    const [match] = keywordMatches('Saboneteira', [keyword('sabonete', 1)]);

    expect(match.inTitle).toBe(false);
  });
});

describe('listingSignals', () => {
  const attribute = (id: number, mandatory = false): CategoryAttribute => ({
    id,
    name: `Atributo ${id}`,
    mandatory,
  });
  const optional = (count: number) =>
    Array.from({ length: count }, (_, index) => attribute(index + 1));

  const listing = (change: Partial<Listing> = {}): Listing => ({
    name: 'Saboneteira',
    description: '',
    violation: {},
    images: ['1', '2', '3', '4', '5'],
    imageRatio: null,
    videos: 1,
    attributes: [],
    filledAttributes: [],
    categoryAttributes: [],
    extra: { rating: 4.8, comments: 10, views: null },
    reviews: [],
    keywords: [{ keyword: 'saboneteira', qualityScore: 10, searchVolume: 1 }],
    shopMetrics: [],
    ...change,
  });
  const match = (inFirst45: boolean) => ({
    keyword: 'saboneteira',
    searchVolume: 1,
    inTitle: inFirst45,
    inFirst45,
  });
  const signal = (
    code: string,
    change: Partial<Listing> = {},
    matches = [match(true)],
    variants: ListingVariant[] | null = [],
  ) =>
    listingSignals(listing(change), matches, variants).find(
      (candidate) => candidate.code === code,
    );

  it('marks only mandatory attributes as a Shopee rule', () => {
    const signals = listingSignals(listing(), [match(true)], []);

    expect(
      signals.filter((candidate) => candidate.source === 'shopee'),
    ).toEqual([expect.objectContaining({ code: 'mandatory_attributes' })]);
    expect(signals.every((candidate) => candidate.pillar === 'listing')).toBe(
      true,
    );
  });

  describe('title_keywords', () => {
    it('is attention when none of the 5 is in the first 45 characters', () => {
      expect(signal('title_keywords', {}, [match(false)])?.status).toBe(
        'attention',
      );
    });

    it('is ok when one is', () => {
      expect(
        signal('title_keywords', {}, [match(false), match(true)]),
      ).toMatchObject({ status: 'ok', value: ['saboneteira'] });
    });

    it('is not enough data when Shopee sends no keywords', () => {
      expect(signal('title_keywords', { keywords: [] }, [])?.status).toBe(
        'not_enough_data',
      );
      expect(signal('title_keywords', { keywords: null }, [])?.status).toBe(
        'not_enough_data',
      );
    });
  });

  describe('attributes', () => {
    it('lists the empty mandatory attributes by name', () => {
      expect(
        signal('mandatory_attributes', {
          categoryAttributes: [attribute(1, true), attribute(2, true)],
          filledAttributes: [2],
        }),
      ).toMatchObject({
        status: 'problem',
        source: 'shopee',
        value: ['Atributo 1'],
      });
    });

    it('is ok when every mandatory attribute is filled', () => {
      expect(
        signal('mandatory_attributes', {
          categoryAttributes: [attribute(1, true)],
          filledAttributes: [1],
        })?.status,
      ).toBe('ok');
    });

    it.each([
      [5, 'attention'],
      [9, 'attention'],
      [10, 'ok'],
    ])('reads %i of 19 optional attributes as %s', (filled, expected) => {
      expect(
        signal('optional_attributes', {
          categoryAttributes: [attribute(100, true), ...optional(19)],
          filledAttributes: [100, ...optional(filled).map(({ id }) => id)],
        }),
      ).toMatchObject({
        status: expected,
        value: { filled, total: 19 },
      });
    });

    it('is not enough data when the category could not be read', () => {
      expect(
        signal('mandatory_attributes', { categoryAttributes: null })?.status,
      ).toBe('not_enough_data');
      expect(
        signal('optional_attributes', { categoryAttributes: null })?.status,
      ).toBe('not_enough_data');
    });
  });

  describe('rating', () => {
    it.each([
      [4.49, 'attention'],
      [4.5, 'ok'],
    ])('reads %d as %s', (rating, expected) => {
      expect(signal('rating', { extra: { rating, comments: 3 } })?.status).toBe(
        expected,
      );
    });

    it('is not enough data with no reviews or no extra info', () => {
      expect(
        signal('rating', { extra: { rating: 0, comments: 0, views: null } })
          ?.status,
      ).toBe('not_enough_data');
      expect(signal('rating', { extra: null })?.status).toBe('not_enough_data');
    });
  });

  it.each([
    [4, 'attention'],
    [5, 'ok'],
  ])('reads %i photos as %s', (count, expected) => {
    const images = Array.from({ length: count }, String);
    expect(signal('photos', { images })).toMatchObject({
      status: expected,
      value: count,
      reference: 5,
    });
  });

  it.each([
    [0, 'attention'],
    [1, 'ok'],
  ])('reads %i videos as %s', (videos, expected) => {
    expect(signal('video', { videos })?.status).toBe(expected);
  });

  describe('stock', () => {
    const variant = (
      name: string,
      stockAvailable: number,
      isActive = true,
    ): ListingVariant => ({ name, stockAvailable, isActive });

    it('names the active variants with no stock', () => {
      expect(
        signal(
          'stock',
          {},
          [match(true)],
          [
            variant('Branca', 0),
            variant('Preta', 3),
            variant('Azul', 0, false),
          ],
        ),
      ).toMatchObject({ status: 'attention', value: ['Branca'] });
    });

    it('is ok when every active variant has stock', () => {
      expect(
        signal('stock', {}, [match(true)], [variant('Branca', 1)])?.status,
      ).toBe('ok');
    });

    it('is not enough data when the product is not in the catalog', () => {
      expect(signal('stock', {}, [match(true)], null)?.status).toBe(
        'not_enough_data',
      );
    });
  });
});

describe('marketSignals', () => {
  const ads = (
    impressions: number,
    clicks: number,
    roas: number | null = 5,
    breakEvenRoas: number | null = 3,
  ): MarketFigures['ads'] => ({ impressions, clicks, roas, breakEvenRoas });
  const signal = (code: string, figures: Partial<MarketFigures>, views = 40) =>
    marketSignals(
      { sales: { units7d: 1, units30d: 3 }, ads: ads(1000, 50), ...figures },
      views,
    ).find((candidate) => candidate.code === code);

  it('marks every market signal as a reference', () => {
    const signals = marketSignals(
      { sales: { units7d: 0, units30d: 0 }, ads: ads(300, 4, 1, 3) },
      null,
    );

    expect(
      signals.map(({ pillar, code, source }) => [pillar, code, source]),
    ).toEqual([
      ['market', 'sales_30d', 'reference'],
      ['market', 'ads_ctr', 'reference'],
      ['market', 'ads_roas', 'reference'],
    ]);
  });

  describe('sales_30d', () => {
    it('is a problem with no unit sold in 30 days, showing views only as a value', () => {
      expect(
        signal('sales_30d', { sales: { units7d: 0, units30d: 0 } }, 12),
      ).toMatchObject({
        status: 'problem',
        value: { units7d: 0, units30d: 0, views: 12 },
      });
    });

    it('is ok with one unit', () => {
      expect(
        signal('sales_30d', { sales: { units7d: 0, units30d: 1 } })?.status,
      ).toBe('ok');
    });

    it('is not enough data when orders are not synced', () => {
      expect(signal('sales_30d', { sales: null })).toMatchObject({
        status: 'not_enough_data',
        value: null,
      });
    });
  });

  describe('ads_ctr', () => {
    it.each([
      [299, 10, 'not_enough_data'],
      [300, 4, 'attention'],
      [300, 5, 'ok'],
    ])(
      'reads %i impressions and %i clicks as %s',
      (impressions, clicks, expected) => {
        expect(
          signal('ads_ctr', { ads: ads(impressions, clicks) })?.status,
        ).toBe(expected);
      },
    );

    it('shows impressions, clicks and the rate', () => {
      expect(signal('ads_ctr', { ads: ads(300, 5) })).toMatchObject({
        value: { impressions: 300, clicks: 5, ctr: 5 / 300 },
        reference: { ctr: 0.015, minImpressions: 300 },
      });
    });

    it('is not enough data when ads are not synced', () => {
      expect(signal('ads_ctr', { ads: null })?.status).toBe('not_enough_data');
    });
  });

  describe('ads_roas', () => {
    it.each([
      [2.99, 3, 'problem'],
      [3, 3, 'ok'],
      [5, null, 'not_enough_data'],
      [null, 3, 'not_enough_data'],
    ])(
      'reads ROAS %p against break-even %p as %s',
      (roas, breakEven, expected) => {
        expect(
          signal('ads_roas', { ads: ads(1000, 50, roas, breakEven) }),
        ).toMatchObject({
          status: expected,
          value: roas,
          reference: breakEven,
        });
      },
    );
  });
});
