export const LISTING_SOURCE = Symbol('LISTING_SOURCE');

export type Pillar = 'block' | 'listing' | 'market' | 'shop';
export type SignalStatus = 'problem' | 'attention' | 'ok' | 'not_enough_data';
export type SignalSource = 'shopee' | 'reference';

export interface Signal {
  pillar: Pillar;
  code: string;
  status: SignalStatus;
  source: SignalSource;
  value: unknown;
  reference: unknown;
}

export interface ShopMetric {
  name: string;
  current: number | null;
  target: { value: number; comparator: string } | null;
}

export interface CategoryAttribute {
  id: number;
  name: string;
  mandatory: boolean;
}

export interface SuggestedKeyword {
  keyword: string;
  qualityScore: number;
  searchVolume: number;
}

export interface Review {
  rating: number;
  text: string;
  date: string;
}

export interface ListingAttribute {
  id: number;
  values: string[];
}

export interface Listing {
  name: string;
  description: string;
  violation: Record<string, unknown>;
  images: string[];
  imageRatio: string | null;
  videos: number;
  attributes: ListingAttribute[];
  filledAttributes: number[];
  categoryAttributes: CategoryAttribute[] | null;
  extra: {
    rating: number | null;
    comments: number;
    views: number | null;
  } | null;
  reviews: Review[] | null;
  keywords: SuggestedKeyword[] | null;
  shopMetrics: ShopMetric[] | null;
}

export interface ListingVariant {
  name: string;
  isActive: boolean;
  stockAvailable: number;
}

export interface KeywordMatch {
  keyword: string;
  searchVolume: number;
  inTitle: boolean;
  inFirst45: boolean;
}

export const REFERENCE = {
  minRating: 4.5,
  titleChars: 45,
  topKeywords: 5,
  minQualityScore: 8,
  minPhotos: 5,
  minVideos: 1,
  optionalShare: 0.5,
  salesDays: 30,
  minAdImpressions: 300,
  minAdCtr: 0.015,
} as const;

export interface MarketFigures {
  sales: { units7d: number; units30d: number } | null;
  ads: {
    impressions: number;
    clicks: number;
    roas: number | null;
    breakEvenRoas: number | null;
  } | null;
}

export interface ListingSource {
  read(userId: string, itemId: string): Promise<Listing | null>;
}

const ITEM_STATUS: Record<string, SignalStatus> = {
  NORMAL: 'ok',
  BANNED: 'problem',
  SHOPEE_DELETE: 'problem',
  REVIEWING: 'attention',
  UNLIST: 'attention',
  SELLER_DELETE: 'attention',
};

const ORDER: SignalStatus[] = ['problem', 'attention', 'not_enough_data', 'ok'];

const COMPARATORS: Record<string, (value: number, target: number) => boolean> =
  {
    '<': (value, target) => value < target,
    '<=': (value, target) => value <= target,
    '>': (value, target) => value > target,
    '>=': (value, target) => value >= target,
    '=': (value, target) => value === target,
  };

export function blockSignals(violation: Record<string, unknown>): Signal[] {
  const value = Object.fromEntries(
    Object.entries(violation).filter(
      ([field]) => field !== 'item_id' && field !== 'item_name',
    ),
  );
  const status = ITEM_STATUS[String(value.item_status)] ?? 'attention';
  const deboost =
    typeof value.deboost === 'boolean'
      ? value.deboost
        ? 'problem'
        : 'ok'
      : 'not_enough_data';
  const block = { pillar: 'block', source: 'shopee', reference: null } as const;
  return [
    { ...block, code: 'item_status', status, value },
    { ...block, code: 'deboost', status: deboost, value },
  ];
}

export function shopSignals(metrics: ShopMetric[] | null): Signal[] {
  const shop = { pillar: 'shop', source: 'shopee' } as const;
  if (!metrics) {
    return [
      {
        ...shop,
        code: 'shop_performance',
        status: 'not_enough_data',
        value: null,
        reference: null,
      },
    ];
  }
  return metrics
    .filter((metric) => metric.current !== null)
    .map(({ name, current, target }) => {
      const meets = target && COMPARATORS[target.comparator];
      return {
        ...shop,
        code: name,
        status: !meets
          ? 'not_enough_data'
          : meets(current!, target.value)
            ? 'ok'
            : 'problem',
        value: current,
        reference: target,
      };
    });
}

export function bySeverity(signals: Signal[]): Signal[] {
  return [...signals].sort(
    (a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status),
  );
}

export function keywordMatches(
  title: string,
  keywords: SuggestedKeyword[],
): KeywordMatch[] {
  const titleWords = positionedWords(title);
  return keywords
    .filter(({ qualityScore }) => qualityScore >= REFERENCE.minQualityScore)
    .sort((a, b) => b.searchVolume - a.searchVolume)
    .slice(0, REFERENCE.topKeywords)
    .map(({ keyword, searchVolume }) => {
      const words = positionedWords(keyword).map(({ word }) => word);
      const inTitle =
        words.length > 0 &&
        words.every((word) => titleWords.some((t) => t.word === word));
      const inFirst45 =
        inTitle &&
        titleWords.some(
          (t) => t.word === words[0] && t.at < REFERENCE.titleChars,
        );
      return { keyword, searchVolume, inTitle, inFirst45 };
    });
}

export function listingSignals(
  listing: Listing,
  matches: KeywordMatch[],
  variants: ListingVariant[] | null,
): Signal[] {
  return [
    titleSignal(listing.keywords && matches),
    ...attributeSignals(listing.categoryAttributes, listing.filledAttributes),
    ratingSignal(listing.extra),
    reference(
      'photos',
      listing.images.length < REFERENCE.minPhotos ? 'attention' : 'ok',
      listing.images.length,
      REFERENCE.minPhotos,
    ),
    reference(
      'video',
      listing.videos < REFERENCE.minVideos ? 'attention' : 'ok',
      listing.videos,
      REFERENCE.minVideos,
    ),
    stockSignal(variants),
  ];
}

function titleSignal(matches: KeywordMatch[] | null): Signal {
  const reference_ = {
    chars: REFERENCE.titleChars,
    top: REFERENCE.topKeywords,
    minQualityScore: REFERENCE.minQualityScore,
  };
  if (!matches?.length) {
    return reference('title_keywords', 'not_enough_data', null, reference_);
  }
  const first = matches.filter((match) => match.inFirst45);
  return reference(
    'title_keywords',
    first.length ? 'ok' : 'attention',
    first.map((match) => match.keyword),
    reference_,
  );
}

function attributeSignals(
  tree: CategoryAttribute[] | null,
  filled: number[],
): Signal[] {
  if (!tree) {
    return [
      {
        pillar: 'listing',
        code: 'mandatory_attributes',
        status: 'not_enough_data',
        source: 'shopee',
        value: null,
        reference: null,
      },
      reference(
        'optional_attributes',
        'not_enough_data',
        null,
        REFERENCE.optionalShare,
      ),
    ];
  }
  const missing = tree
    .filter(
      (attribute) => attribute.mandatory && !filled.includes(attribute.id),
    )
    .map((attribute) => attribute.name);
  const optional = tree.filter((attribute) => !attribute.mandatory);
  const filledOptional = optional.filter((attribute) =>
    filled.includes(attribute.id),
  ).length;
  return [
    {
      pillar: 'listing',
      code: 'mandatory_attributes',
      status: missing.length ? 'problem' : 'ok',
      source: 'shopee',
      value: missing,
      reference: null,
    },
    reference(
      'optional_attributes',
      filledOptional < optional.length * REFERENCE.optionalShare
        ? 'attention'
        : 'ok',
      { filled: filledOptional, total: optional.length },
      REFERENCE.optionalShare,
    ),
  ];
}

function ratingSignal(extra: Listing['extra']): Signal {
  if (!extra || extra.comments === 0 || extra.rating === null) {
    return reference('rating', 'not_enough_data', null, REFERENCE.minRating);
  }
  return reference(
    'rating',
    extra.rating < REFERENCE.minRating ? 'attention' : 'ok',
    extra.rating,
    REFERENCE.minRating,
  );
}

function stockSignal(variants: ListingVariant[] | null): Signal {
  if (!variants) return reference('stock', 'not_enough_data', null, 0);
  const empty = variants
    .filter((variant) => variant.isActive && variant.stockAvailable === 0)
    .map((variant) => variant.name);
  return reference('stock', empty.length ? 'attention' : 'ok', empty, 0);
}

function reference(
  code: string,
  status: SignalStatus,
  value: unknown,
  reference_: unknown,
): Signal {
  return {
    pillar: 'listing',
    code,
    status,
    source: 'reference',
    value,
    reference: reference_,
  };
}

function positionedWords(text: string) {
  const plain = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return [...plain.matchAll(/[\p{L}\p{N}]+/gu)].map((match) => ({
    word: match[0],
    at: match.index,
  }));
}

export function marketSignals(
  { sales, ads }: MarketFigures,
  views: number | null,
): Signal[] {
  const market = { pillar: 'market', source: 'reference' } as const;
  const ctr = ads?.impressions ? ads.clicks / ads.impressions : null;
  return [
    {
      ...market,
      code: 'sales_30d',
      status: !sales
        ? 'not_enough_data'
        : sales.units30d === 0
          ? 'problem'
          : 'ok',
      value: sales && { ...sales, views },
      reference: { days: REFERENCE.salesDays, minUnits: 1 },
    },
    {
      ...market,
      code: 'ads_ctr',
      status:
        !ads || ads.impressions < REFERENCE.minAdImpressions
          ? 'not_enough_data'
          : ctr! < REFERENCE.minAdCtr
            ? 'attention'
            : 'ok',
      value: ads && { impressions: ads.impressions, clicks: ads.clicks, ctr },
      reference: {
        ctr: REFERENCE.minAdCtr,
        minImpressions: REFERENCE.minAdImpressions,
      },
    },
    {
      ...market,
      code: 'ads_roas',
      status:
        !ads || ads.roas === null || ads.breakEvenRoas === null
          ? 'not_enough_data'
          : ads.roas < ads.breakEvenRoas
            ? 'problem'
            : 'ok',
      value: ads?.roas ?? null,
      reference: ads?.breakEvenRoas ?? null,
    },
  ];
}
