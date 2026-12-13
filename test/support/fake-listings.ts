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
  failing: string | null = null;

  answer(call: FakeCall): FakeAnswer {
    if (call.path.startsWith('/api/v2/auth/')) return tokens(1);
    const endpoint = call.path.split('/').pop()!;
    if (endpoint === this.failing) {
      return { body: { error: 'error_server', response: {} } };
    }
    if (endpoint === 'get_item_violation_info') {
      const found = this.items.filter(
        (item) => String(item.item_id) === call.query.item_id_list,
      );
      return found.length
        ? { body: { error: '', response: { item_list: found } } }
        : { body: { error: 'error_param', message: 'item not found' } };
    }
    return { body: { error: '', response: { metric_list: this.metrics } } };
  }
}
