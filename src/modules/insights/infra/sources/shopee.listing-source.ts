import { ShopeeRequestFailedError } from '../../../../common/errors/shopee.errors';
import type { Pacer } from '../../../../common/shopee/pacer';
import {
  optionalNumber,
  optionalText,
  record,
  records,
  text,
  type Payload,
} from '../../../../common/shopee/payload';
import { withRetries } from '../../../../common/shopee/retry';
import type { ShopeeShopGateway } from '../../../shopee.connection/application/shopee-shop.gateway';
import type {
  Listing,
  ListingSource,
  ShopMetric,
} from '../../domain/listing-diagnosis';

const NOT_THIS_SHOP = 'error_param';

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
    const violation = await this.violation(session, itemId);
    if (!violation) return null;
    return {
      name: text(violation.item_name),
      violation,
      shopMetrics: await this.once(() => this.shopMetrics(session)),
    };
  }

  private async violation(session: ShopSession, itemId: string) {
    try {
      const response = await withRetries(
        () =>
          this.get(session, 'product/get_item_violation_info', {
            item_id_list: itemId,
          }),
        this.pause,
        {
          delaysMs: [1_000, 3_000],
          retries: ({ shopeeError }) =>
            shopeeError !== 'unexpected_response' &&
            shopeeError !== NOT_THIS_SHOP,
        },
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
