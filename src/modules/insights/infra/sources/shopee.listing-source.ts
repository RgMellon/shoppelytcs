import { ShopeeRequestFailedError } from '../../../../common/errors/shopee.errors';
import type { Pacer } from '../../../../common/shopee/pacer';
import {
  integer,
  optionalNumber,
  optionalText,
  record,
  records,
  text,
  type Payload,
} from '../../../../common/shopee/payload';
import { type RetryPolicy, withRetries } from '../../../../common/shopee/retry';
import type { ShopeeShopGateway } from '../../../shopee.connection/application/shopee-shop.gateway';
import type {
  CategoryAttribute,
  Listing,
  ListingSource,
  Review,
  ShopMetric,
  SuggestedKeyword,
} from '../../domain/listing-diagnosis';

const NOT_THIS_SHOP = 'error_param';
const MAX_REVIEWS = 50;
const PRIMARY_RETRIES: RetryPolicy = {
  delaysMs: [1_000, 3_000],
  retries: ({ shopeeError }) =>
    shopeeError !== 'unexpected_response' && shopeeError !== NOT_THIS_SHOP,
};

type Gateway = Pick<ShopeeShopGateway, 'session'>;
type ShopSession = Awaited<ReturnType<Gateway['session']>>;

export class ShopeeListingSource implements ListingSource {
  constructor(
    private readonly gateway: Gateway,
    private readonly pacer: Pick<Pacer, 'wait'>,
    private readonly pause: (ms: number) => Promise<void>,
  ) {}

  async read(userId: string, itemId: string): Promise<Listing | null> {
    const session = await this.gateway.session(userId, () => this.pacer.wait());
    const violation = await this.firstItem(
      session,
      'product/get_item_violation_info',
      itemId,
    );
    if (!violation) return null;
    const base = await this.firstItem(
      session,
      'product/get_item_base_info',
      itemId,
    );
    if (!base) return null;
    const image = base.image ? record(base.image) : {};
    const [categoryAttributes, extra, reviews, keywords, shopMetrics] =
      await Promise.all([
        this.once(() => this.categoryAttributes(session, base.category_id)),
        this.once(() => this.extra(session, itemId)),
        this.once(() => this.reviews(session, itemId)),
        this.once(() => this.keywords(session, itemId)),
        this.once(() => this.shopMetrics(session)),
      ]);
    const attributes = records(base.attribute_list ?? [])
      .map((attribute) => ({
        id: integer(attribute.attribute_id),
        values: records(attribute.attribute_value_list ?? []).map((value) =>
          [
            optionalText(value.original_value_name),
            optionalText(value.value_unit),
          ]
            .filter(Boolean)
            .join(' '),
        ),
      }))
      .filter((attribute) => attribute.values.length > 0);
    return {
      name: text(base.item_name),
      description: optionalText(base.description) ?? '',
      violation,
      images: texts(image.image_url_list),
      imageRatio: optionalText(image.image_ratio),
      videos: Array.isArray(base.video_info) ? base.video_info.length : 0,
      attributes,
      filledAttributes: attributes.map((attribute) => attribute.id),
      categoryAttributes,
      extra,
      reviews,
      keywords,
      shopMetrics,
    };
  }

  private async firstItem(
    session: ShopSession,
    path: string,
    itemId: string,
  ): Promise<Payload | null> {
    try {
      const response = await withRetries(
        () => this.get(session, path, { item_id_list: itemId }),
        this.pause,
        PRIMARY_RETRIES,
      );
      return records(response.item_list ?? [])[0] ?? null;
    } catch (error) {
      if (
        error instanceof ShopeeRequestFailedError &&
        error.shopeeError === NOT_THIS_SHOP
      ) {
        return null;
      }
      throw error;
    }
  }

  private async categoryAttributes(
    session: ShopSession,
    categoryId: unknown,
  ): Promise<CategoryAttribute[]> {
    const response = await this.get(session, 'product/get_attribute_tree', {
      category_id_list: String(integer(categoryId)),
      language: 'pt-br',
    });
    const [category] = records(response.list);
    return records(category?.attribute_tree ?? []).map((attribute) => ({
      id: integer(attribute.attribute_id),
      name:
        records(attribute.multi_lang ?? [])
          .map((translation) => optionalText(translation.value))
          .find(Boolean) ?? text(attribute.name),
      mandatory: attribute.mandatory === true,
    }));
  }

  private async extra(session: ShopSession, itemId: string) {
    const response = await this.get(session, 'product/get_item_extra_info', {
      item_id_list: itemId,
    });
    const [item] = records(response.item_list ?? []);
    if (!item) return null;
    return {
      rating: optionalNumber(item.rating_star),
      comments: optionalNumber(item.comment_count) ?? 0,
      views: optionalNumber(item.views),
    };
  }

  /** Only rating, text and date leave here: never the buyer's name. */
  private async reviews(
    session: ShopSession,
    itemId: string,
  ): Promise<Review[]> {
    const response = await this.get(session, 'product/get_comment', {
      item_id: itemId,
      cursor: '',
      page_size: String(MAX_REVIEWS),
    });
    // shortcut: one page of what Shopee sends, sorted here; page by next_cursor if it turns out not to be newest first
    return records(response.item_comment_list ?? [])
      .map((comment) => ({
        rating: integer(comment.rating_star),
        text: optionalText(comment.comment) ?? '',
        date: new Date(integer(comment.create_time) * 1000).toISOString(),
      }))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, MAX_REVIEWS);
  }

  private async keywords(
    session: ShopSession,
    itemId: string,
  ): Promise<SuggestedKeyword[]> {
    const response = await this.get(
      session,
      'ads/get_recommended_keyword_list',
      { item_id: itemId },
    );
    return records(response.suggested_keyword_list ?? []).map((keyword) => ({
      keyword: text(keyword.keyword),
      qualityScore: optionalNumber(keyword.quality_score) ?? 0,
      searchVolume: optionalNumber(keyword.search_volume) ?? 0,
    }));
  }

  private async shopMetrics(session: ShopSession): Promise<ShopMetric[]> {
    const response = await this.get(
      session,
      'account_health/get_shop_performance',
      {},
    );
    return records(response.metric_list).map((metric) => {
      const target =
        metric.target === null || metric.target === undefined
          ? null
          : record(metric.target);
      const value = target && optionalNumber(target.value);
      const comparator = target && optionalText(target.comparator);
      return {
        name: text(metric.metric_name),
        current: optionalNumber(metric.current_period),
        target:
          value === null || comparator === null ? null : { value, comparator },
      };
    });
  }

  /** Secondary reads: tried once, and a failure only blanks their signals. */
  private async once<T>(read: () => Promise<T>): Promise<T | null> {
    try {
      return await read();
    } catch (error) {
      if (error instanceof ShopeeRequestFailedError) return null;
      throw error;
    }
  }

  private async get(
    session: ShopSession,
    path: string,
    query: Record<string, string>,
  ): Promise<Payload> {
    const body = await session.request({
      method: 'GET',
      path: `/api/v2/${path}`,
      query,
    });
    return record(body.response ?? {});
  }
}

function texts(value: unknown): string[] {
  return Array.isArray(value) ? value.map(text) : [];
}
