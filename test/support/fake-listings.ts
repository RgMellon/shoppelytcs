import { type FakeAnswer, type FakeCall, tokens } from './fake-shopee';

export interface FakeItem {
  item_id: number;
  item_name: string;
  item_status: string;
  deboost: boolean;
  [field: string]: unknown;
}

export class FakeListings {
  items: FakeItem[] = [];
  metrics: Record<string, unknown>[] = [];
  description = 'Saboneteira de inox para banheiro';
  images: string[] = ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg'];
  videos: unknown[] = [{ video_url: 'v.mp4' }];
  attributes: Record<string, unknown>[] = [];
  tree: Record<string, unknown>[] = [];
  extra: Record<string, number> = { rating_star: 4.8, comment_count: 2 };
  comments: Record<string, unknown>[] = [];
  keywords: Record<string, unknown>[] = [];
  failing: string | null = null;

  answer(call: FakeCall): FakeAnswer {
    if (call.path.startsWith('/api/v2/auth/')) return tokens(1);
    const endpoint = call.path.split('/').pop()!;
    if (endpoint === this.failing) {
      return { body: { error: 'error_server', response: {} } };
    }
    const item = this.items.find(
      ({ item_id }) =>
        String(item_id) === (call.query.item_id_list ?? call.query.item_id),
    );
    const respond = (response: object) => ({ body: { error: '', response } });
    switch (endpoint) {
      case 'get_item_violation_info':
        return item
          ? respond({ item_list: [item] })
          : { body: { error: 'error_param', message: 'item not found' } };
      case 'get_item_base_info':
        return respond({
          item_list: item
            ? [
                {
                  item_id: item.item_id,
                  item_name: item.item_name,
                  description: this.description,
                  category_id: 101143,
                  attribute_list: this.attributes,
                  image: { image_url_list: this.images, image_ratio: '1:1' },
                  video_info: this.videos,
                },
              ]
            : [],
        });
      case 'get_attribute_tree':
        return respond({ list: [{ attribute_tree: this.tree }] });
      case 'get_item_extra_info':
        return respond({ item_list: [{ ...this.extra, item_id: 1 }] });
      case 'get_comment':
        return respond({ item_comment_list: this.comments, more: false });
      case 'get_recommended_keyword_list':
        return respond({ suggested_keyword_list: this.keywords });
      default:
        return respond({ metric_list: this.metrics });
    }
  }
}
