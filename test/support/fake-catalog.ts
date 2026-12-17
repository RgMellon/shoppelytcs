import { type FakeAnswer, type FakeCall, tokens } from './fake-shopee';

export interface FakeModel {
  id: number;
  name?: string;
  price: number;
  stock: number;
  tierIndex?: number[];
}

export interface FakeProduct {
  id: number;
  name: string;
  hasModel?: boolean;
  images?: string[];
  colors?: { name: string; image?: string }[];
  models: FakeModel[];
}

function priceAndStock(price: number, stock: number) {
  return {
    price_info: [{ current_price: price, original_price: price + 10 }],
    stock_info_v2: {
      summary_info: {
        total_available_stock: stock,
        total_reserved_stock: 1,
      },
    },
  };
}

export class FakeCatalog {
  products: FakeProduct[] = [];
  failing: (call: FakeCall) => boolean = () => false;

  answer = (call: FakeCall): FakeAnswer => {
    if (call.path.startsWith('/api/v2/auth/')) return tokens(1);
    if (this.failing(call)) return { body: { error: 'error_server' } };
    const respond = (response: object) => ({ body: { error: '', response } });
    if (call.path.endsWith('/get_item_list')) {
      const offset = Number(call.query.offset);
      const page = this.products.slice(offset, offset + 100);
      return respond({
        item: page.map((product) => ({ item_id: product.id })),
        total_count: this.products.length,
        has_next_page: offset + 100 < this.products.length,
      });
    }
    if (call.path.endsWith('/get_item_base_info')) {
      const ids = call.query.item_id_list.split(',').map(Number);
      return respond({
        item_list: this.products
          .filter((product) => ids.includes(product.id))
          .map((product) => ({
            item_id: product.id,
            item_name: product.name,
            item_status: 'NORMAL',
            has_model: product.hasModel ?? true,
            ...(product.images && {
              image: { image_url_list: product.images },
            }),
          })),
      });
    }
    const product = this.products.find(
      (candidate) => candidate.id === Number(call.query.item_id),
    );
    return respond({
      tier_variation: product?.colors && [
        {
          name: 'Cor',
          option_list: product.colors.map((color) => ({
            option: color.name,
            ...(color.image && { image: { image_url: color.image } }),
          })),
        },
      ],
      model: (product?.models ?? []).map((model) => ({
        model_id: model.id,
        model_name: model.name ?? '',
        tier_index: model.tierIndex,
        ...priceAndStock(model.price, model.stock),
      })),
    });
  };
}
